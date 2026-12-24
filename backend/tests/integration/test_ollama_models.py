"""Search models run by this computer's Ollama (RAD-216): off until an admin turns it on,
says what to do when Ollama or the model is missing, and re-embeds on a switch. Ollama is an
httpx.MockTransport."""

import json
from collections.abc import Iterator
from pathlib import Path

import httpx
import pytest
from httpx import AsyncClient
from sqlalchemy import select, update
from sqlalchemy.ext.asyncio import AsyncSession

from radicle.folio.db.models import FolioChunk
from radicle.folio.services import rag
from radicle.platform.services import embeddings, ollama
from tests.conftest import Team, run_jobs
from tests.fake_embedder import FakeEmbedder, activate_fake, fake_models
from tests.integration.folio_helpers import API as DOCS
from tests.integration.folio_helpers import METADATA

API = "/api/v1/admin/embeddings"
QWEN, GEMMA = "ollama-qwen3-embedding-4b", "ollama-embeddinggemma"


class FakeOllama:
    def __init__(self) -> None:
        self.models: list[dict[str, str]] = [{"name": "qwen3-embedding:4b"}]
        self.open = True
        self.short = False
        self.asked: list[dict] = []

    def __call__(self, request: httpx.Request) -> httpx.Response:
        assert request.url.host == "127.0.0.1"
        if not self.open:
            raise httpx.ConnectError("refused", request=request)
        if request.url.path == "/api/tags":
            return httpx.Response(200, json={"models": self.models})
        assert request.url.path == "/api/embed"
        body = json.loads(request.content)
        self.asked.append(body)
        if body["model"] not in {m["name"].removesuffix(":latest") for m in self.models}:
            return httpx.Response(404, json={"error": "model not found"})
        size = 3 if self.short else body["dimensions"]
        rows = [FakeEmbedder.vector(t) + [0.0] * size for t in body["input"]]
        return httpx.Response(200, json={"embeddings": [r[:size] for r in rows]})


@pytest.fixture
def fake(monkeypatch: pytest.MonkeyPatch, tmp_path: Path) -> Iterator[FakeOllama]:
    server = FakeOllama()
    monkeypatch.setattr(ollama, "transport", httpx.MockTransport(server))
    with fake_models(monkeypatch, tmp_path):
        yield server


def _model(body: dict, model_id: str) -> dict:
    return next(m for m in body["models"] if m["id"] == model_id)


async def _on(client: AsyncClient, team: Team, **body: object) -> httpx.Response:
    headers = team.instance.headers
    return await client.put(f"{API}/ollama", headers=headers, json={"enabled": True} | body)


async def _publish(client: AsyncClient, team: Team, title: str, md: str) -> None:
    h = team.instance.headers
    await client.post(f"{DOCS}/spaces", headers=h, json={"key": "docs", "name": "Docs"})
    body = {"space": "docs", "kind": "page", "title": title}
    node = (await client.post(f"{DOCS}/nodes", headers=h, json=body)).json()["id"]
    draft = {"content_md": md, "metadata": METADATA}
    assert (await client.put(f"{DOCS}/nodes/{node}/draft", headers=h, json=draft)).is_success
    assert (await client.post(f"{DOCS}/nodes/{node}/publish", headers=h, json={})).is_success


async def test_it_is_off_until_an_admin_turns_it_on(
    client: AsyncClient, team: Team, fake: FakeOllama
) -> None:
    h = team.instance.headers
    fake.open = False  # nobody asks it anything while it is off
    body = (await client.get(API, headers=h)).json()
    assert body["ollama"] == {
        "enabled": False,
        "url": "http://127.0.0.1:11434",
        "answers": False,
        "error": None,
    }
    assert _model(body, QWEN)["state"] == "available" and _model(body, QWEN)["runner"] == "ollama"
    r = await client.post(f"{API}/{QWEN}/activate", headers=h)
    assert r.status_code == 409 and "Ollama is off here" in r.json()["detail"]

    fake.open = True
    body = (await _on(client, team)).json()
    assert body["ollama"]["enabled"] and body["ollama"]["answers"] and body["active"] is None
    assert _model(body, QWEN)["state"] == "ready"
    assert _model(body, GEMMA)["state"] == "missing"
    assert _model(body, GEMMA)["command"] == "ollama pull embeddinggemma"


async def test_a_switch_re_embeds_and_turning_it_off_goes_back_to_words(
    client: AsyncClient, db: AsyncSession, team: Team, fake: FakeOllama
) -> None:
    h = team.instance.headers
    await activate_fake(db)
    await _publish(client, team, "Facturas", "Cómo cobrar una factura vencida.")
    await run_jobs(db)
    assert set(await db.scalars(select(FolioChunk.embedding_model))) == {embeddings.DEFAULT_MODEL}

    await _on(client, team)
    r = await client.post(f"{API}/{QWEN}/activate", headers=h)
    assert r.status_code == 200 and r.json()["active"] == QWEN and not r.json()["embedded"]["done"]
    assert rag.REEMBED_JOB in await run_jobs(db)
    rows = list(await db.scalars(select(FolioChunk)))
    assert {(c.embedding_model, c.embedding_dims) for c in rows} == {(QWEN, 1536)}

    r = await client.get(f"{DOCS}/search", headers=h, params={"q": "factura", "mode": "semantic"})
    assert [i["title"] for i in r.json()["items"]] == ["Facturas"]
    assert fake.asked[-1]["input"] == [embeddings.CATALOG[QWEN].query_prefix + "factura"]

    r = await client.put(f"{API}/ollama", headers=h, json={"enabled": False})
    assert r.json()["active"] is None and not r.json()["ollama"]["enabled"]
    r = await client.get(f"{DOCS}/search", headers=h, params={"q": "factura"})
    assert r.json()["items"][0]["matched_by"] == ["text"]


async def test_docs_published_with_ollama_closed_catch_up(
    client: AsyncClient, db: AsyncSession, team: Team, fake: FakeOllama
) -> None:
    h = team.instance.headers
    await _on(client, team)
    await client.post(f"{API}/{QWEN}/activate", headers=h)
    fake.open = False
    await _publish(client, team, "Rosas", "Riego de las rosas en verano.")
    await run_jobs(db)
    r = await client.get(f"{DOCS}/search", headers=h, params={"q": "rosas"})
    assert r.json()["items"][0]["matched_by"] == ["text"]
    body = (await client.get(API, headers=h)).json()
    assert "Open the Ollama app" in body["ollama"]["error"] and body["embedded"]["done"] == 0

    fake.open = True
    await rag.catch_up(db)
    assert rag.REEMBED_JOB in await run_jobs(db)
    body = (await client.get(API, headers=h)).json()
    assert body["embedded"]["done"] == body["embedded"]["total"] > 0
    await rag.catch_up(db)  # nothing missing: no new job
    assert rag.REEMBED_JOB not in await run_jobs(db)


async def test_errors_say_what_to_do(client: AsyncClient, team: Team, fake: FakeOllama) -> None:
    h = team.instance.headers
    await _on(client, team)
    r = await client.post(f"{API}/{GEMMA}/activate", headers=h)
    assert r.status_code == 503 and "ollama pull embeddinggemma" in r.json()["detail"]
    r = await client.post(f"{API}/{GEMMA}/download", headers=h)
    assert r.status_code == 409 and "ollama pull embeddinggemma" in r.json()["detail"]
    try_it = {"query": "a", "passage": "b"}
    r = await client.post(f"{API}/{GEMMA}/test", headers=h, json=try_it)
    assert r.status_code == 503 and "ollama pull embeddinggemma" in r.json()["detail"]
    fake.short = True
    r = await client.post(f"{API}/{QWEN}/test", headers=h, json=try_it)
    assert r.status_code == 503 and "another size" in r.json()["detail"]
    fake.open = False
    r = await client.post(f"{API}/{QWEN}/activate", headers=h)
    assert r.status_code == 503 and "Open the Ollama app" in r.json()["detail"]

    r = await _on(client, team, url="http://192.168.1.20:11434")
    assert r.status_code == 422 and "is not this computer" in r.json()["detail"]
    assert (await client.get(API, headers=h)).json()["ollama"]["url"] == ollama.DEFAULT_URL


async def test_a_model_ollama_sends_to_its_cloud_does_not_count(
    client: AsyncClient, team: Team, fake: FakeOllama
) -> None:
    fake.models = [{"name": "qwen3-embedding:4b", "remote_host": "https://ollama.com:443"}]
    assert _model((await _on(client, team)).json(), QWEN)["state"] == "missing"
    r = await client.post(f"{API}/{QWEN}/activate", headers=team.instance.headers)
    assert r.status_code == 503


async def test_while_one_replaces_the_other_both_answer(
    client: AsyncClient, db: AsyncSession, team: Team, fake: FakeOllama
) -> None:
    h = team.instance.headers
    fake.models.append({"name": "embeddinggemma:latest"})
    await _on(client, team)
    await client.post(f"{API}/{GEMMA}/activate", headers=h)
    await _publish(client, team, "Facturas", "Cómo cobrar una factura vencida.")
    await run_jobs(db)
    await client.post(f"{API}/{QWEN}/activate", headers=h)
    r = await client.get(f"{DOCS}/search", headers=h, params={"q": "factura", "mode": "semantic"})
    assert [i["title"] for i in r.json()["items"]] == ["Facturas"]
    assert {a["model"] for a in fake.asked[-2:]} == {"qwen3-embedding:4b", "embeddinggemma"}
    await db.execute(update(FolioChunk).values(embedding=None, embedding_model=None))
    assert (await client.delete(f"{API}/{QWEN}", headers=h)).status_code == 204
    assert (await client.get(API, headers=h)).json()["active"] is None


@pytest.mark.parametrize("role", ["admin", "member", "agent"])
async def test_only_instance_admins(
    client: AsyncClient, team: Team, fake: FakeOllama, role: str
) -> None:
    r = await client.put(
        f"{API}/ollama", headers=team.by_role(role).headers, json={"enabled": True}
    )
    assert r.status_code == 403
