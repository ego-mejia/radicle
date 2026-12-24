"""The RAG index (Folio 1.6): the chunks of each node's published version, with flat
metadata for filters and an embedding when a search model is set.

`folio_reindex_node` is idempotent: it deletes the node's chunks and writes them again from
what is published now, so the index always mirrors the last published, live version.
Whiteboards are never published: their text is indexed as it is drawn (Folio 3.5).
It runs after publishing, restoring, moving, deleting and changing restrictions.
"""

import logging
import uuid
from dataclasses import dataclass
from typing import Any

from sqlalchemy import Text, cast, delete, exists, func, or_, select, text, update
from sqlalchemy.ext.asyncio import AsyncSession

from radicle.folio.db.models import (
    FolioChunk,
    FolioNode,
    FolioPageRestriction,
    FolioSpace,
    FolioVersion,
    NodeKind,
    RestrictionMode,
)
from radicle.folio.db.whiteboards import FolioWhiteboard
from radicle.folio.services import chunking, ui_element_doc, vectors, visual_index
from radicle.platform.db.models import User, utcnow
from radicle.platform.services import embeddings, queue

log = logging.getLogger("radicle.folio.rag")

REINDEX_JOB = "folio_reindex_node"
REEMBED_JOB = "folio_reembed"
CATCH_UP_JOB = "folio_reembed_catch_up"
BATCH = 64
CATCH_UP = 200  # pages a run brings up to date


async def schedule(db: AsyncSession, node_ids: list[uuid.UUID]) -> None:
    """Queue a reindex for each node; a reindex already waiting covers a new request."""
    for node_id in node_ids:
        await queue.enqueue(
            db, REINDEX_JOB, queueing_lock=f"folio-reindex-{node_id}", node_id=str(node_id)
        )


async def subtree(db: AsyncSession, node: FolioNode) -> list[uuid.UUID]:
    """The node and everything under it."""
    tree = select(FolioNode.id).where(FolioNode.id == node.id).cte("subtree", recursive=True)
    tree = tree.union_all(select(FolioNode.id).where(FolioNode.parent_id == tree.c.id))
    return list(await db.scalars(select(tree.c.id)))


async def _ancestry(db: AsyncSession, node: FolioNode) -> list[FolioNode]:
    chain = [node]
    while chain[-1].parent_id is not None:
        parent = await db.get(FolioNode, chain[-1].parent_id)
        if parent is None:
            break
        chain.append(parent)
    return chain


async def _restricted(db: AsyncSession, chain: list[FolioNode]) -> bool:
    found = await db.scalar(
        select(
            exists().where(
                FolioPageRestriction.node_id.in_([n.id for n in chain]),
                FolioPageRestriction.mode == RestrictionMode.view,
            )
        )
    )
    return bool(found)


async def ensure_index(db: AsyncSession, dims: int) -> None:
    """One HNSW index per embedding dimension (ADR 0037). Call it before writing chunks:
    making an index waits for whoever is writing them, so two jobs that made it after
    writing would wait for each other."""
    name = f"ix_folio_chunks_embedding_{dims}"
    # Not to_regclass: it can keep answering what it saw before waiting for the lock.
    here = text("SELECT EXISTS (SELECT FROM pg_indexes WHERE indexname = :name)")
    if await db.scalar(here, {"name": name}):
        return
    await db.execute(select(func.pg_advisory_xact_lock(func.hashtext(name))))
    if await db.scalar(here, {"name": name}):
        return  # another job made it meanwhile
    await db.execute(
        text(
            f"CREATE INDEX IF NOT EXISTS {name} ON folio_chunks "
            f"USING hnsw ((embedding::vector({dims})) vector_cosine_ops) "
            f"WHERE embedding_dims = {dims}"
        )
    )


@dataclass(frozen=True)
class _Source:
    """What gets indexed: a published version, or a whiteboard as it is drawn."""

    title: str
    content_json: dict[str, Any]
    metadata_: dict[str, Any]
    author_id: uuid.UUID | None
    version_id: uuid.UUID | None = None
    number: int | None = None


async def _source(db: AsyncSession, node: FolioNode) -> _Source | None:
    if node.kind == NodeKind.whiteboard:
        board = await db.get(FolioWhiteboard, node.id)
        lines = board.text.splitlines() if board else []
        paragraphs = [
            {"type": "paragraph", "content": [{"type": "text", "text": t}]} for t in lines
        ]
        author = (board.updated_by if board else None) or node.created_by
        return _Source(node.title, {"type": "doc", "content": paragraphs}, {}, author)
    if node.published_version_id is None:
        return None
    version = await db.get(FolioVersion, node.published_version_id)
    if version is None:  # pragma: no cover - the published version always exists
        return None
    return _Source(
        version.title,
        version.content_json,
        version.metadata_,
        version.author_id,
        version.id,
        version.number,
    )


def _entries(
    source: _Source, base: dict[str, Any]
) -> list[tuple[chunking.Chunk, dict[str, Any], dict[str, Any] | None]]:
    """The page's sections, then its visuals with their own title, description and tags
    (RAD-204). A UI element's preview is left out: elements have their own catalog."""
    skip = base["doc_type"] == ui_element_doc.DOC_TYPE
    visuals = [] if skip else visual_index.collect(source.content_json)
    base = base | {"visuals": len(visuals)}
    sections = chunking.chunk(source.content_json)
    out: list[tuple[chunking.Chunk, dict[str, Any], dict[str, Any] | None]] = [
        (c, base, None) for c in sections
    ]
    for v in visuals:
        piece = chunking.Chunk(len(out), v.heading_path, v.anchor, v.text, chunking.tokens(v.text))
        about = {
            "title": v.title or source.title,
            "description": v.description,
            "labels": v.tags,
            "project": v.project or base["project"],
        }
        shown = {"key": v.key, "kind": v.kind, "tags": v.tags, "block": v.block}
        out.append((piece, base | about, shown | {"page": source.title}))
    return out


async def index_node(db: AsyncSession, node_id: uuid.UUID, *, embed: bool = True) -> int:
    """Rebuild the node's chunks; returns how many there are now. Without `embed` it takes
    no time and they are found by words, until a job gives them their vectors."""
    if embed and (dims := await vectors.dims(db)):
        await ensure_index(db, dims)
    await db.execute(delete(FolioChunk).where(FolioChunk.node_id == node_id))
    node = await db.get(FolioNode, node_id)
    if node is None:
        return 0
    source = await _source(db, node)
    if source is None:
        return 0
    space = await db.get(FolioSpace, node.space_id)
    chain = await _ancestry(db, node)
    gone = any(n.deleted_at or n.archived_at for n in chain)
    if space is None or space.deleted_at is not None or gone:
        return 0  # deleted or archived: out of the index
    author = await db.get(User, source.author_id) if source.author_id else None
    meta = source.metadata_
    base: dict[str, Any] = {
        "space": space.key,
        "node_kind": node.kind.value,
        "doc_type": meta.get("doc_type"),
        "labels": meta.get("labels", []),
        "audiences": meta.get("audiences", []),
        "language": meta.get("language"),
        "owner": meta.get("owner"),
        "project": meta.get("docket_project"),
        "author": author.handle if author else None,
        "version": source.number,
        "published_at": node.published_at.isoformat() if node.published_at else None,
        "title": source.title,
        "description": meta.get("description", ""),
        "restricted": await _restricted(db, chain),
        "status": node.status.value,
    }
    entries = _entries(source, base)
    inputs = [chunking.embedding_input(m["title"], m["description"], c) for c, m, _ in entries]
    found = await vectors.passages(db, inputs) if entries and embed else None
    url = f"/folio/p/{node.id}-{node.slug}"
    for i, (c, about, visual) in enumerate(entries):
        vector = found.vectors[i] if found else None
        db.add(
            FolioChunk(
                node_id=node.id,
                version_id=source.version_id,
                position=c.position,
                heading_path=c.heading_path,
                anchor=c.anchor,
                text=c.text,
                token_count=c.token_count,
                metadata_={
                    **about,
                    "section": " > ".join(c.heading_path),
                    "url": f"{url}#{c.anchor}" if c.anchor else url,
                },
                visual=visual,
                embedding=vector,
                embedding_dims=len(vector) if vector else None,
                embedding_model=found.model if found else None,
                embedded_at=utcnow() if vector else None,
            )
        )
    await db.flush()
    return len(entries)


@queue.handler(REINDEX_JOB)
async def reindex_node(db: AsyncSession, node_id: str, **_: Any) -> None:
    await index_node(db, uuid.UUID(node_id))


async def reembed_missing(db: AsyncSession, *, commit: bool = False) -> int:
    """Embed the chunks without a vector from the current model: new ones, and all of them
    after the admin switches models. Rows are updated by id, so a node reindexed meanwhile
    is simply skipped. With `commit`, each batch is committed as it is done."""
    model = await vectors.current(db)
    if model is None:
        return 0
    stale = or_(FolioChunk.embedding.is_(None), FolioChunk.embedding_model.is_distinct_from(model))
    rows = list(await db.scalars(select(FolioChunk).where(stale).order_by(FolioChunk.id)))
    done = 0
    for start in range(0, len(rows), BATCH):
        batch = rows[start : start + BATCH]
        inputs = []
        for c in batch:
            meta = c.metadata_
            piece = chunking.Chunk(c.position, c.heading_path, c.anchor, c.text, c.token_count)
            inputs.append(
                chunking.embedding_input(meta.get("title", ""), meta.get("description", ""), piece)
            )
        found = await vectors.passages(db, inputs)
        if found is None or found.model != model:
            break
        await ensure_index(db, len(found.vectors[0]))
        for c, vector in zip(batch, found.vectors, strict=True):
            await db.execute(
                update(FolioChunk)
                .where(FolioChunk.id == c.id)
                .execution_options(synchronize_session=False)
                .values(
                    embedding=vector,
                    embedding_dims=len(vector),
                    embedding_model=model,
                    embedded_at=utcnow(),
                )
            )
            done += 1
        if commit:
            await db.commit()
    return done


@queue.handler(REEMBED_JOB)
async def reembed(db: AsyncSession, **_: Any) -> None:
    await reembed_missing(db, commit=True)


async def _model_switched(db: AsyncSession, model_id: str | None) -> None:
    """Docs re-embed with the new search model, in the worker, one run at a time."""
    await queue.enqueue(db, REEMBED_JOB, queueing_lock="folio-reembed", lock="folio-reembed")


async def _without_visuals(db: AsyncSession) -> list[uuid.UUID]:
    """Pages indexed before their visuals had an entry each (RAD-204)."""
    before = select(FolioChunk.node_id).where(~FolioChunk.metadata_.has_key("visuals"))
    drawn = cast(FolioVersion.content_json, Text).regexp_match(
        f'"type": "({"|".join(visual_index.TYPES)})"'
    )
    query = (
        select(FolioNode.id)
        .join(FolioVersion, FolioVersion.id == FolioNode.published_version_id)
        .where(FolioNode.id.in_(before), drawn)
        .limit(CATCH_UP)
    )
    return list(await db.scalars(query))


@queue.handler(CATCH_UP_JOB)
async def catch_up(db: AsyncSession, **_: Any) -> None:
    """Docs published while the model couldn't answer (Ollama closed) get their vectors, a
    re-embedding that stopped halfway goes on, and the visuals of older pages get indexed."""
    await schedule(db, await _without_visuals(db))
    model = await vectors.current(db)
    if model is None:
        return
    done, total = await _coverage(db, model)
    if done < total:
        await _model_switched(db, model)


async def _coverage(db: AsyncSession, model_id: str) -> tuple[int, int]:
    """Docs chunks this model has embedded, out of all of them."""
    made = func.count().filter(FolioChunk.embedding_model == model_id)
    row = (await db.execute(select(made, func.count()).select_from(FolioChunk))).one()
    return int(row[0]), int(row[1])


embeddings.on_switch.append(_model_switched)
embeddings.coverage.append(_coverage)
