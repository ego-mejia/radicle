"""The vectors Docs search compares (RAD-203): from the local model the admin picked in
Admin, or else from the AI provider. A chunk records which model made its vector, and a
question is only compared with vectors from that same model."""

import logging
from collections.abc import Sequence
from dataclasses import dataclass

from sqlalchemy.ext.asyncio import AsyncSession

from radicle.platform.services import ai, embeddings
from radicle.platform.services.embedder import EmbedderUnavailable

log = logging.getLogger("radicle.folio.vectors")

BATCH = 64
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
