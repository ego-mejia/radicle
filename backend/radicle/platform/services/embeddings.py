"""Local embedding models for Docs search (RAD-203). The admin picks a model from the
catalog; the worker downloads its files into the data dir and checks them, and from then on
vectors are computed on this machine, offline. One model is active at a time."""

import hashlib
import logging
import shutil
import uuid
from collections.abc import Awaitable, Callable
from pathlib import Path
from typing import Any

import httpx
from sqlalchemy import select, update
from sqlalchemy.ext.asyncio import AsyncSession

from radicle.platform.config import get_settings
from radicle.platform.db.models import EmbeddingModel, utcnow
from radicle.platform.errors import Conflict, NotFound
from radicle.platform.services import queue
from radicle.platform.services.embedder import (
    CATALOG,
    DEFAULT_MODEL,
    Embedder,
    ModelFile,
    ModelSpec,
    OnnxEmbedder,
)

log = logging.getLogger(__name__)

DOWNLOAD_JOB = "embedding_model_download"
HF = "https://huggingface.co"
STALE_SECONDS = 300
# Tests swap this for an httpx.MockTransport; nothing is downloaded in tests.
transport: httpx.AsyncBaseTransport | None = None

# Tests swap this for a fake that needs no files.
factory: Callable[[ModelSpec, Path], Embedder] = OnnxEmbedder
_loaded: dict[str, Embedder] = {}
# Apps run these when the active model changes, to re-embed what they index.
SwitchHook = Callable[[AsyncSession, str | None], Awaitable[None]]
on_switch: list[SwitchHook] = []
# Apps say how many of their vectors a model made, out of how many, to show re-embedding.
CoverageHook = Callable[[AsyncSession, str], Awaitable[tuple[int, int]]]
coverage: list[CoverageHook] = []


def models_root() -> Path:
    settings = get_settings()
    return Path(settings.models_dir or Path(settings.storage_dir).parent / "models")


def spec_for(model_id: str) -> ModelSpec:
    spec = CATALOG.get(model_id)
    if spec is None:
        raise NotFound(f"There is no model {model_id}. Pick one of: {', '.join(CATALOG)}.")
    return spec


def embedder_for(spec: ModelSpec) -> Embedder:
    if spec.id not in _loaded:
        _loaded[spec.id] = factory(spec, models_root() / spec.id)
    return _loaded[spec.id]


async def active(db: AsyncSession) -> Embedder | None:
    """The model Docs search embeds with, or None when the admin hasn't picked one."""
    model_id = await db.scalar(
        select(EmbeddingModel.model_id).where(
            EmbeddingModel.active.is_(True), EmbeddingModel.state == "ready"
        )
    )
    spec = CATALOG.get(model_id) if model_id else None
    return embedder_for(spec) if spec else None


def _on_disk(spec: ModelSpec) -> int:
    folder = models_root() / spec.id
    total = 0
    for f in spec.files_here():
        for path in (folder / f.name, folder / f"{f.name}.part"):
            if path.exists():
                total += path.stat().st_size
                break
    return total


async def status(db: AsyncSession) -> list[dict[str, Any]]:
    """Every model in the catalog with its state here. Download progress is read from the
    files on disk, so the job never writes to the database while it downloads."""
    rows = {r.model_id: r for r in await db.scalars(select(EmbeddingModel))}
    out = []
    for spec in CATALOG.values():
        row = rows.get(spec.id)
        state = row.state if row else "available"
        out.append(
            {
                "id": spec.id,
                "name": spec.name,
                "repo": spec.repo,
                "license": spec.license,
                "languages": spec.languages,
                "dims": spec.dims,
                "size_bytes": spec.size,
                "default": spec.id == DEFAULT_MODEL,
                "state": state,
                "downloaded_bytes": spec.size if state == "ready" else _on_disk(spec),
                "error": row.error if row else None,
                "active": bool(row and row.active),
                "downloaded_at": row.downloaded_at if row else None,
            }
        )
    return out


def _busy(row: EmbeddingModel | None, spec: ModelSpec) -> bool:
    """Queued, or downloading with a file that grew in the last few minutes. A download
    whose worker died stops counting as busy, so it can be asked for again."""
    if row is None or row.state not in ("queued", "downloading"):
        return False
    if row.state == "queued":
        return True
    folder = models_root() / spec.id
    stamps = [row.updated_at.timestamp()]
    stamps += [p.stat().st_mtime for p in folder.glob("*.part")] if folder.exists() else []
    return utcnow().timestamp() - max(stamps) < STALE_SECONDS


async def request_download(db: AsyncSession, model_id: str, user_id: uuid.UUID | None) -> None:
    spec = spec_for(model_id)
    row = await db.get(EmbeddingModel, spec.id)
    if row and (row.state == "ready" or _busy(row, spec)):
        return
    if row is None:
        row = EmbeddingModel(model_id=spec.id)
        db.add(row)
    row.state, row.error, row.updated_by, row.updated_at = "queued", None, user_id, utcnow()
    await db.flush()
    await queue.enqueue(
        db, DOWNLOAD_JOB, queueing_lock=f"embedding-model-{spec.id}", model_id=spec.id
    )


async def _fetch(client: httpx.AsyncClient, spec: ModelSpec, f: ModelFile, folder: Path) -> None:
    target = folder / f.name
    if target.exists() and target.stat().st_size == f.size:
        return
    part = folder / f"{f.name}.part"
    digest = hashlib.sha256()
    url = f"{HF}/{spec.repo}/resolve/{spec.revision}/{f.path}"
    async with client.stream("GET", url) as response:
        if response.status_code != 200:
            raise ValueError(f"{f.path}: the server answered {response.status_code}")
        with part.open("wb") as out:
            async for chunk in response.aiter_bytes(1 << 20):
                digest.update(chunk)
                out.write(chunk)
    if part.stat().st_size != f.size or digest.hexdigest() != f.sha256:
        part.unlink()
        raise ValueError(f"{f.path} arrived damaged (its checksum doesn't match)")
    part.replace(target)


@queue.handler(DOWNLOAD_JOB)
async def download(db: AsyncSession, model_id: str, **_: Any) -> None:
    """Download a model's files and check each one's size and SHA-256 before using it."""
    spec = CATALOG.get(model_id)
    row = await db.get(EmbeddingModel, model_id)
    if spec is None or row is None:
        return
    row.state, row.error, row.updated_at = "downloading", None, utcnow()
    await db.commit()
    folder = models_root() / spec.id
    try:
        folder.mkdir(parents=True, exist_ok=True)
        timeout = httpx.Timeout(60.0, connect=30.0)
        async with httpx.AsyncClient(
            transport=transport, follow_redirects=True, timeout=timeout
        ) as client:
            for f in spec.files_here():
                await _fetch(client, spec, f, folder)
    except (httpx.HTTPError, OSError, ValueError) as exc:
        log.warning("Model %s download failed: %s", model_id, exc)
        row.state, row.error = "failed", f"The download stopped: {exc}. Try again."
        return
    row.state, row.downloaded_at, row.updated_at = "ready", utcnow(), utcnow()


async def embedded(db: AsyncSession, model_id: str) -> tuple[int, int]:
    """How many vectors this model has made so far, out of how many there are."""
    done = total = 0
    for hook in coverage:
        d, t = await hook(db, model_id)
        done, total = done + d, total + t
    return done, total


async def _switched(db: AsyncSession, model_id: str | None) -> None:
    for hook in on_switch:
        await hook(db, model_id)


async def activate(db: AsyncSession, model_id: str, user_id: uuid.UUID | None) -> None:
    """Make a downloaded model the one Docs search uses; apps re-embed with it."""
    spec = spec_for(model_id)
    row = await db.get(EmbeddingModel, spec.id)
    if row is None or row.state != "ready":
        raise Conflict(f"{spec.name} isn't downloaded yet. Download it first, then use it.")
    if row.active:
        return
    await db.execute(update(EmbeddingModel).values(active=False))
    await db.flush()
    row.active, row.updated_by, row.updated_at = True, user_id, utcnow()
    await db.flush()
    await _switched(db, spec.id)


async def remove(db: AsyncSession, model_id: str) -> None:
    """Delete a model's files. Removing the active one turns local search off."""
    spec = spec_for(model_id)
    row = await db.get(EmbeddingModel, spec.id)
    if _busy(row, spec):
        raise Conflict(f"{spec.name} is still downloading. Wait for it to finish first.")
    was_active = bool(row and row.active)
    if row:
        await db.delete(row)
        await db.flush()
    _loaded.pop(spec.id, None)
    shutil.rmtree(models_root() / spec.id, ignore_errors=True)
    if was_active:
        await _switched(db, None)


async def downloaded(db: AsyncSession, model_id: str) -> Embedder:
    """A downloaded model, active or not, to try it or to search with it while the next
    one re-embeds."""
    spec = spec_for(model_id)
    row = await db.get(EmbeddingModel, spec.id)
    if row is None or row.state != "ready":
        raise Conflict(f"{spec.name} isn't downloaded yet. Download it first, then test it.")
    return embedder_for(spec)


async def similarity(db: AsyncSession, model_id: str, query: str, passage: str) -> float:
    """How close two texts are for a downloaded model, from -1 to 1, to try it out."""
    embedder = await downloaded(db, model_id)
    [a], [b] = await embedder.embed_queries([query]), await embedder.embed_passages([passage])
    return round(sum(x * y for x, y in zip(a, b, strict=True)), 4)
