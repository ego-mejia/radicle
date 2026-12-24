"""Admin, search models: the local embedding models Docs search runs on this machine
(RAD-203). Pick one, download it, try it on two phrases and switch to it. Turning on this
computer's Ollama adds two that it runs (RAD-216)."""

import time
from datetime import datetime

from fastapi import APIRouter, Response
from pydantic import Field

from radicle.platform.api.deps import Db, InstanceAdmin
from radicle.platform.api.schemas import Input, Output
from radicle.platform.db.models import User
from radicle.platform.services import audit, embeddings, ollama

router = APIRouter(tags=["ai"])


class EmbeddingModelOut(Output):
    id: str
    name: str
    repo: str = Field(description="Where the files come from, on Hugging Face")
    license: str
    languages: int
    dims: int
    size_bytes: int = Field(description="What it takes on disk once downloaded")
    default: bool
    runner: str = Field(description="radicle: it downloads and runs it; ollama: Ollama does")
    command: str | None = Field(description="What to run in a terminal so Ollama has it")
    state: str = Field(
        description="available, queued, downloading, ready or failed; missing when Ollama "
        "answers and doesn't have it"
    )
    downloaded_bytes: int
    error: str | None
    active: bool
    downloaded_at: datetime | None


class EmbeddedOut(Output):
    done: int = Field(description="Vectors the active model has made")
    total: int = Field(description="Vectors there are to make")


class OllamaOut(Output):
    enabled: bool = Field(description="Off until an admin turns it on")
    url: str
    answers: bool = Field(description="Whether Ollama answered just now; false when it is off")
    error: str | None = Field(description="What to do when it is on and doesn't answer")


class OllamaIn(Input):
    enabled: bool
    url: str | None = Field(
        default=None,
        max_length=200,
        description="This computer's address for Ollama; others are refused. Default: as it was",
    )


class EmbeddingModelsOut(Output):
    models: list[EmbeddingModelOut]
    ollama: OllamaOut
    active: str | None = Field(description="The model Docs search uses; null: search by words")
    embedded: EmbeddedOut | None = Field(description="Re-embedding progress of the active model")


class SimilarityIn(Input):
    query: str = Field(min_length=1, max_length=2000)
    passage: str = Field(min_length=1, max_length=2000)


class SimilarityOut(Output):
    similarity: float = Field(description="From -1 to 1; closer to 1 means closer meaning")
    latency_ms: int


async def _list(db: Db) -> EmbeddingModelsOut:
    config = await ollama.load(db)
    library = await ollama.library(config.url) if config.enabled else None
    models = [EmbeddingModelOut(**m) for m in await embeddings.status(db, library)]
    active = next((m.id for m in models if m.active), None)
    embedded = None
    if active:
        done, total = await embeddings.embedded(db, active)
        embedded = EmbeddedOut(done=done, total=total)
    error = library.error if library else None
    return EmbeddingModelsOut(
        models=models,
        active=active,
        embedded=embedded,
        ollama=OllamaOut(
            enabled=config.enabled,
            url=config.url,
            answers=library is not None and error is None,
            error=error,
        ),
    )


def _audit(db: Db, admin: User, action: str, model_id: str) -> None:
    audit.record(
        db,
        admin,
        "settings.change",
        target_type="instance",
        target_id="embeddings",
        after={"model": model_id, "action": action},
    )


@router.get("/admin/embeddings", response_model=EmbeddingModelsOut)
async def list_models(_: InstanceAdmin, db: Db) -> EmbeddingModelsOut:
    return await _list(db)


@router.put("/admin/embeddings/ollama", response_model=EmbeddingModelsOut)
async def use_ollama(body: OllamaIn, admin: InstanceAdmin, db: Db) -> EmbeddingModelsOut:
    """Use the Ollama of this computer for search models, or stop using it. Radicle never
    downloads a model there nor starts it."""
    await embeddings.use_ollama(db, body.enabled, body.url)
    _audit(db, admin, "ollama_on" if body.enabled else "ollama_off", "ollama")
    return await _list(db)


@router.post(
    "/admin/embeddings/{model_id}/download", response_model=EmbeddingModelsOut, status_code=202
)
async def download_model(model_id: str, admin: InstanceAdmin, db: Db) -> EmbeddingModelsOut:
    """The worker downloads the files and checks them; poll the list for progress."""
    await embeddings.request_download(db, model_id, admin.id)
    _audit(db, admin, "download", model_id)
    return await _list(db)


@router.post("/admin/embeddings/{model_id}/activate", response_model=EmbeddingModelsOut)
async def activate_model(model_id: str, admin: InstanceAdmin, db: Db) -> EmbeddingModelsOut:
    """Docs search embeds with this model from now on; documents are re-embedded."""
    await embeddings.activate(db, model_id, admin.id)
    _audit(db, admin, "activate", model_id)
    return await _list(db)


@router.delete("/admin/embeddings/{model_id}", status_code=204)
async def delete_model(model_id: str, admin: InstanceAdmin, db: Db) -> Response:
    """Delete its files; one of Ollama's only stops being used. Deleting the active model
    turns semantic search off."""
    await embeddings.remove(db, model_id)
    _audit(db, admin, "delete", model_id)
    return Response(status_code=204)


@router.post("/admin/embeddings/{model_id}/test", response_model=SimilarityOut)
async def try_model(model_id: str, body: SimilarityIn, _: InstanceAdmin, db: Db) -> SimilarityOut:
    """Embed two phrases on this machine and say how close they are."""
    start = time.perf_counter()
    score = await embeddings.similarity(db, model_id, body.query, body.passage)
    return SimilarityOut(similarity=score, latency_ms=round((time.perf_counter() - start) * 1000))
