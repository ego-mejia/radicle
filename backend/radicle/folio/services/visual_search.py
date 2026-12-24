"""Finding visuals (RAD-204, ADR 0076): the diagrams, images, charts and interactive SVGs of
the pages a person can see, by meaning and by words, like the pages themselves. Without a
question, the newest first."""

import base64
import re
import uuid
from collections import Counter
from dataclasses import dataclass
from datetime import datetime
from typing import Any

from pgvector.sqlalchemy import Vector
from sqlalchemy import ColumnElement, Float, cast, func, select
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.ext.asyncio import AsyncSession

from radicle.folio.db.models import FolioAsset, FolioChunk, FolioNode
from radicle.folio.services import access, search, vectors
from radicle.folio.services.visual_index import KINDS
from radicle.platform.db.models import User
from radicle.platform.errors import NotFound
from radicle.platform.services import images
from radicle.platform.storage import get_storage

MAX_DRAWN = 64 * 1024  # bytes of a block a list sends; a bigger one is drawn on its own
MAX_LISTED = 500


@dataclass(frozen=True)
class Filters:
    space: str | None = None
    project: str | None = None
    kind: str | None = None
    tag: str | None = None


@dataclass(frozen=True)
class Hit:
    chunk: FolioChunk
    similarity: float | None = None  # to the question, from the local search model

    @property
    def visual(self) -> dict[str, Any]:
        return self.chunk.visual or {}

    @property
    def id(self) -> str:
        return f"{self.chunk.node_id}.{self.visual['key']}"

    @property
    def published_at(self) -> datetime | None:
        at = self.chunk.metadata_.get("published_at")
        return datetime.fromisoformat(at) if at else None

    @property
    def light_block(self) -> dict[str, Any] | None:
        block = self.visual["block"]
        attrs = block.get("attrs") or {}
        size = len(str(attrs.get("code") or attrs.get("source") or "").encode())
        return block if size <= MAX_DRAWN else None


@dataclass(frozen=True)
class Found:
    items: list[Hit]
    kinds: list[tuple[str, int]]  # before filtering by kind


def _where(visible: ColumnElement[bool], f: Filters) -> list[ColumnElement[bool]]:
    clauses = [visible, FolioChunk.visual.is_not(None)]
    if f.space:
        clauses.append(FolioChunk.metadata_["space"].astext == f.space)
    if f.project:
        clauses.append(FolioChunk.metadata_["project"].astext == f.project.strip().upper())
    if f.tag:
        tag = f.tag.strip().lower().lstrip("#")
        clauses.append(FolioChunk.visual["tags"].contains(cast([tag], JSONB)))
    return clauses


async def _by_words(
    db: AsyncSession, where: list[ColumnElement[bool]], q: str, *, some: bool
) -> list[FolioChunk]:
    """The ones with every word; with `some`, the ones with any when none has them all."""
    whole = search.words(q)
    for query in (whole, search.any_word(whole)) if some and search.plain(q) else (whole,):
        rank = func.ts_rank(FolioChunk.search_vector, query)
        found = await db.scalars(
            select(FolioChunk)
            .join(FolioNode, FolioNode.id == FolioChunk.node_id)
            .where(*where, FolioChunk.search_vector.op("@@")(query))
            .order_by(rank.desc(), FolioChunk.id)
            .limit(search.CANDIDATES)
        )
        if rows := list(found):
            return rows
    return []


async def _by_meaning(
    db: AsyncSession, where: list[ColumnElement[bool]], q: str
) -> list[tuple[FolioChunk, float]]:
    """The closest to the question; none without a search model or when it can't answer."""
    try:
        asked = await vectors.queries(db, q)
    except vectors.Unavailable:
        return []
    out: dict[int, tuple[FolioChunk, float]] = {}
    for model, vector in asked:  # two while a new model embeds what the other one had
        dims = Vector(len(vector))
        distance = cast(FolioChunk.embedding, dims).op("<=>", return_type=Float)(cast(vector, dims))
        rows = await db.execute(
            select(FolioChunk, distance)
            .join(FolioNode, FolioNode.id == FolioChunk.node_id)
            .where(*where, FolioChunk.embedding_dims == len(vector))
            .where(FolioChunk.embedding_model == model)
            .order_by(distance, FolioChunk.id)
            .limit(search.CANDIDATES)
        )
        for chunk, far in rows.all():
            out.setdefault(chunk.id, (chunk, round(1.0 - float(far), 4)))
    return sorted(out.values(), key=lambda pair: -pair[1])


async def _ranked(db: AsyncSession, where: list[ColumnElement[bool]], q: str) -> list[Hit]:
    """Both lists fused like a docs search: 1 / (60 + rank) from each."""
    near = await _by_meaning(db, where, q)
    close = {chunk.id: score for chunk, score in near}
    chunks: dict[int, FolioChunk] = {}
    score: dict[int, float] = {}
    # A shared "of" or "the" is a worse clue than the meaning: only without a search model.
    words = await _by_words(db, where, q, some=not near)
    for ranked in (words, [chunk for chunk, _ in near]):
        for rank, chunk in enumerate(ranked, start=1):
            chunks[chunk.id] = chunk
            score[chunk.id] = score.get(chunk.id, 0) + 1.0 / (search.RRF_K + rank)
    for key, chunk in chunks.items():
        score[key] *= search.BOOST.get(chunk.metadata_.get("status", ""), 1.0)
    best = sorted(score, key=lambda key: -score[key])
    return [Hit(chunks[key], close.get(key)) for key in best]


async def find(
    db: AsyncSession, user: User, *, q: str = "", filters: Filters | None = None, limit: int = 24
) -> Found:
    """The visuals most like the question, best first, or the newest ones without it."""
    f = filters or Filters()
    where = _where(await access.node_filter(db, user), f)
    if q.strip():
        hits = await _ranked(db, where, q.strip())
    else:
        newest = FolioChunk.metadata_["published_at"].astext.desc().nulls_last()
        rows = await db.scalars(
            select(FolioChunk)
            .join(FolioNode, FolioNode.id == FolioChunk.node_id)
            .where(*where)
            .order_by(newest, FolioChunk.node_id, FolioChunk.position)
            .limit(MAX_LISTED)
        )
        hits = [Hit(chunk) for chunk in rows]
    count = Counter(h.visual["kind"] for h in hits)
    shown = [h for h in hits if f.kind in (None, h.visual["kind"])]
    return Found(shown[:limit], [(k, count[k]) for k in KINDS if count[k]])


async def get(db: AsyncSession, user: User, ref: str) -> Hit:
    """One visual by the id a search gave."""
    node_id, _, key = ref.partition(".")
    try:
        page = uuid.UUID(node_id)
    except ValueError:
        page = None
    where = _where(await access.node_filter(db, user), Filters())
    chunk = await db.scalar(
        select(FolioChunk)
        .join(FolioNode, FolioNode.id == FolioChunk.node_id)
        .where(*where, FolioChunk.node_id == page)
        .where(FolioChunk.visual["key"].astext == key)
        .limit(1)
    )
    if chunk is None:
        raise NotFound(
            f"There is no visual '{ref}'. It may have changed since you found it: search again "
            "with GET /folio/visuals (search_visuals over MCP).",
            code="visual_not_found",
        )
    return Hit(chunk)


async def thumbnail(db: AsyncSession, hit: Hit) -> str | None:
    """An uploaded image, small and as a data: URL, for a chat that can't open Radicle's
    own address. The other visuals are drawn from their block."""
    attrs = hit.visual["block"].get("attrs") or {}
    if not re.fullmatch(r"[0-9a-f-]{36}", str(attrs.get("assetId") or "")):
        return None
    asset = await db.get(FolioAsset, uuid.UUID(attrs["assetId"]))
    if asset is None or asset.node_id != hit.chunk.node_id or not images.is_image(asset.mime_type):
        return None
    try:
        data = await get_storage().get(asset.storage_key)
        small = images.variant(data, images.VARIANTS["thumb"]).data
    except (OSError, ValueError):
        return None
    return f"data:image/webp;base64,{base64.b64encode(small).decode()}"
