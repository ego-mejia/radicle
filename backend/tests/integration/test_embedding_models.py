"""Local embedding models (RAD-203): download with checks, switch, remove and try one.
Downloads go to an httpx.MockTransport; nothing leaves the machine."""

import hashlib
from pathlib import Path

import httpx
import pytest
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

from radicle.platform.db.models import EmbeddingModel
from radicle.platform.errors import Conflict, NotFound
from radicle.platform.services import embedder, embeddings
from tests.fake_embedder import FakeEmbedder, fake_models

MODEL = b"onnx weights"
TOKENIZER = b'{"model": {}}'


def _file(name: str, body: bytes) -> embedder.ModelFile:
    return embedder.ModelFile(name, f"onnx/{name}", len(body), hashlib.sha256(body).hexdigest())


TINY = embedder.ModelSpec(
    id="tiny",
    name="Tiny",
    repo="example/tiny",
    revision="abc123",
    license="MIT",
    languages=1,
    dims=16,
    max_tokens=32,
    query_prefix="query: ",
    passage_prefix="passage: ",
    files=(_file("model.onnx", MODEL), _file("tokenizer.json", TOKENIZER)),
)


@pytest.fixture
def tiny(monkeypatch: pytest.MonkeyPatch, tmp_path: Path):  # type: ignore[no-untyped-def]
    monkeypatch.setitem(embedder.CATALOG, "tiny", TINY)
    switched: list[str | None] = []

    async def hook(db: AsyncSession, model_id: str | None) -> None:
        switched.append(model_id)

    monkeypatch.setattr(embeddings, "on_switch", [hook])
    with fake_models(monkeypatch, tmp_path):
        yield switched


async def _counts(db: AsyncSession, model_id: str) -> tuple[int, int]:
    return (1, 3) if model_id == "tiny" else (0, 3)


def _serve(monkeypatch: pytest.MonkeyPatch, model: bytes = MODEL) -> list[str]:
    seen: list[str] = []

    def handler(request: httpx.Request) -> httpx.Response:
        seen.append(request.url.path)
        if request.url.host == "huggingface.co":  # the Hub redirects to its file store
            return httpx.Response(302, headers={"location": f"https://cdn.test{request.url.path}"})
        return httpx.Response(200, content=model if "model" in request.url.path else TOKENIZER)

    monkeypatch.setattr(embeddings, "transport", httpx.MockTransport(handler))
    return seen


async def test_download_checks_files_then_the_model_can_be_used(
    db: AsyncSession, tiny: list[str | None], monkeypatch: pytest.MonkeyPatch, tmp_path: Path
) -> None:
    seen = _serve(monkeypatch)
    await embeddings.request_download(db, "tiny", None)
    await embeddings.request_download(db, "tiny", None)  # asking twice queues one job
    jobs = await db.scalars(
        text("SELECT args->>'model_id' FROM procrastinate_jobs WHERE task_name = :t"),
        {"t": embeddings.DOWNLOAD_JOB},
    )
    assert list(jobs).count("tiny") == 1

    await embeddings.download(db, "tiny")
    assert (tmp_path / "tiny" / "model.onnx").read_bytes() == MODEL
    assert "/example/tiny/resolve/abc123/onnx/model.onnx" in seen
    [row] = [m for m in await embeddings.status(db) if m["id"] == "tiny"]
    assert row["state"] == "ready" and row["downloaded_bytes"] == TINY.size
    assert await embeddings.active(db) is None

    await embeddings.activate(db, "tiny", None)
    current = await embeddings.active(db)
    assert isinstance(current, FakeEmbedder) and current.key == "tiny"
    assert tiny == ["tiny"]
    monkeypatch.setattr(embeddings, "coverage", [_counts, _counts])
    assert await embeddings.embedded(db, "tiny") == (2, 6)
    close = await embeddings.similarity(db, "tiny", "invoice due", "the invoice is due")
    far = await embeddings.similarity(db, "tiny", "invoice due", "garden roses bloom")
    assert close > far


async def test_a_damaged_file_fails_the_download(
    db: AsyncSession, tiny: list[str | None], monkeypatch: pytest.MonkeyPatch, tmp_path: Path
) -> None:
    _serve(monkeypatch, model=b"something else")
    await embeddings.request_download(db, "tiny", None)
    await embeddings.download(db, "tiny")
    row = await db.get(EmbeddingModel, "tiny")
    assert row is not None and row.state == "failed" and "checksum" in (row.error or "")
    assert not (tmp_path / "tiny" / "model.onnx").exists()
    assert not (tmp_path / "tiny" / "model.onnx.part").exists()
    with pytest.raises(Conflict, match="Download it first"):
        await embeddings.activate(db, "tiny", None)

    _serve(monkeypatch)  # asking again after a failure retries
    await embeddings.request_download(db, "tiny", None)
    await embeddings.download(db, "tiny")
    assert (await db.get(EmbeddingModel, "tiny")).state == "ready"  # type: ignore[union-attr]


async def test_unknown_models_and_removing_the_active_one(
    db: AsyncSession, tiny: list[str | None], monkeypatch: pytest.MonkeyPatch, tmp_path: Path
) -> None:
    with pytest.raises(NotFound, match="Pick one of"):
        await embeddings.request_download(db, "gpt-embeddings", None)
    with pytest.raises(Conflict):
        await embeddings.similarity(db, "tiny", "a", "b")
    _serve(monkeypatch)
    await embeddings.request_download(db, "tiny", None)
    await embeddings.download(db, "tiny")
    await embeddings.activate(db, "tiny", None)

    await embeddings.remove(db, "tiny")
    assert await embeddings.active(db) is None
    assert not (tmp_path / "tiny").exists()
    assert tiny == ["tiny", None]
