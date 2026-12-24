"""The vectors Docs search compares (RAD-203): from the local model the admin picked in
Admin, or else from the AI provider. A chunk records which model made its vector, and a
question is only compared with vectors from that same model."""

import logging
from collections.abc import Sequence
from dataclasses import dataclass

from sqlalchemy import ColumnElement, select
from sqlalchemy.dialects.postgresql import distinct_on
from sqlalchemy.ext.asyncio import AsyncSession

from radicle.folio.db.models import FolioChunk, FolioNode
from radicle.platform.errors import Conflict
from radicle.platform.services import ai, embeddings
from radicle.platform.services.embedder import CATALOG, EmbedderUnavailable

log = logging.getLogger("radicle.folio.vectors")

BATCH = 64
TRIAL_DOCS = 200  # docs a model is tried on before using it
# What a question can raise when a model is set but can't answer: search falls back to text.
Unavailable = (ai.AiUnavailable, EmbedderUnavailable)


@dataclass(frozen=True)
class Vectors:
    model: str  # a local model id, or "provider:<model>"
    vectors: list[list[float]]


async def current(db: AsyncSession) -> str | None:
    """Which model new vectors come from, or None when there is none."""
    local = await embeddings.active(db)
    if local:
        return local.key
    cfg = await ai.load(db)
    return f"provider:{cfg.embedding_model}" if cfg.enabled and cfg.embedding_model else None


async def passages(db: AsyncSession, texts: Sequence[str]) -> Vectors | None:
    """Vectors for documents, or None without a model or when it fails (search then falls
    back to full text; `radicle folio reembed` fills them in later)."""
    out: list[list[float]] = []
    local = await embeddings.active(db)
    try:
        if local:
            for start in range(0, len(texts), BATCH):
                out += await local.embed_passages(texts[start : start + BATCH])
            return Vectors(local.key, out)
        cfg = await ai.load(db)
        if not cfg.enabled or not cfg.embedding_model:
            return None
        for start in range(0, len(texts), BATCH):
            out += await ai.embed_many(cfg, list(texts[start : start + BATCH]))
        return Vectors(f"provider:{cfg.embedding_model}", out)
    except Unavailable as exc:
        log.warning("Folio embeddings skipped: %s", exc.detail)
        return None


async def query(db: AsyncSession, q: str) -> tuple[str, list[float]] | None:
    """The question's vector and its model, or None without a model. Raises one of
    `Unavailable` when the model is set but can't answer."""
    local = await embeddings.active(db)
    if local:
        [vector] = await local.embed_queries([q])
        return local.key, vector
    cfg = await ai.load(db)
    if not cfg.enabled or not cfg.embedding_model:
        return None
    return f"provider:{cfg.embedding_model}", (await ai.embed(cfg, q)).vector


async def queries(db: AsyncSession, q: str) -> list[tuple[str, list[float]]]:
    """The question embedded by each model that has vectors in the index: the active one
    and, while it re-embeds after a switch, the one before it, so search keeps finding the
    docs the new model hasn't reached yet."""
    found = await query(db, q)
    if found is None:
        return []
    out = [found]
    others = await db.scalars(
        select(FolioChunk.embedding_model)
        .where(FolioChunk.embedding_model.is_not(None), FolioChunk.embedding_model != found[0])
        .distinct()
    )
    for key in [k for k in others if k in CATALOG]:
        try:
            [vector] = await (await embeddings.downloaded(db, key)).embed_queries([q])
        except (Conflict, EmbedderUnavailable):
            continue  # deleted since: its vectors wait for the re-embedding
        out.append((key, vector))
    return out


def _cosine(a: list[float], b: list[float]) -> float:
    return round(sum(x * y for x, y in zip(a, b, strict=True)), 4)  # unit vectors


@dataclass(frozen=True)
class TrialHit:
    node_id: str
    title: str
    description: str
    score: float


async def trial(
    db: AsyncSession, visible: ColumnElement[bool], model_id: str, q: str, limit: int
) -> list[TrialHit]:
    """Rank the docs by title and description with a downloaded model, active or not, so
    the admin sees what it finds before switching to it."""
    embedder = await embeddings.downloaded(db, model_id)
    rows = (
        await db.execute(
            select(
                FolioChunk.node_id,
                FolioChunk.metadata_["title"].astext,
                FolioChunk.metadata_["description"].astext,
            )
            .join(FolioNode, FolioNode.id == FolioChunk.node_id)
            .where(visible)
            .ext(distinct_on(FolioChunk.node_id))
            .order_by(FolioChunk.node_id)
            .limit(TRIAL_DOCS)
        )
    ).all()
    if not rows:
        return []
    [question] = await embedder.embed_queries([q])
    docs = await embedder.embed_passages([f"{t}. {d or ''}" for _, t, d in rows])
    hits = [
        TrialHit(str(r[0]), r[1], r[2] or "", _cosine(question, v))
        for r, v in zip(rows, docs, strict=True)
    ]
    return sorted(hits, key=lambda h: (-h.score, h.title or ""))[:limit]  # ties by title
