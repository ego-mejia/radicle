"""A stand-in for a local embedding model: words hashed into a few buckets, so texts that
share words land close together. No files, no downloads (RAD-203)."""

import hashlib
import math
import re
from collections.abc import Iterator, Sequence
from contextlib import contextmanager
from pathlib import Path

import pytest
from sqlalchemy.ext.asyncio import AsyncSession

from radicle.platform.db.models import EmbeddingModel
from radicle.platform.services import embeddings

DIMS = 16


class FakeEmbedder:
    def __init__(self, spec: embeddings.ModelSpec, folder: Path | None = None) -> None:
        self.key, self.dims = spec.id, DIMS

    @staticmethod
    def vector(text: str) -> list[float]:
        v = [0.0] * DIMS
        for word in re.findall(r"\w+", text.lower()):
            v[int(hashlib.sha256(word.encode()).hexdigest(), 16) % DIMS] += 1.0
        norm = math.sqrt(sum(x * x for x in v)) or 1.0
        return [x / norm for x in v]

    async def embed_queries(self, texts: Sequence[str]) -> list[list[float]]:
        return [self.vector(t) for t in texts]

    async def embed_passages(self, texts: Sequence[str]) -> list[list[float]]:
        return [self.vector(t) for t in texts]


@contextmanager
def fake_models(monkeypatch: pytest.MonkeyPatch, root: Path) -> Iterator[None]:
    monkeypatch.setattr(embeddings, "factory", FakeEmbedder)
    monkeypatch.setattr(embeddings, "models_root", lambda: root)
    embeddings._loaded.clear()
    try:
        yield
    finally:
        embeddings._loaded.clear()


async def activate_fake(db: AsyncSession, model_id: str = embeddings.DEFAULT_MODEL) -> None:
    """Mark a catalog model as downloaded and active, without its files."""
    db.add(EmbeddingModel(model_id=model_id, state="ready", active=True))
    await db.flush()
