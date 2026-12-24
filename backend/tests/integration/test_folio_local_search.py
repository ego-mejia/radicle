"""Docs search with a local model (RAD-203): publishing embeds with the active model,
semantic search compares only that model's vectors and filters by project, and switching
models re-embeds every doc in the worker. The model is a fake; nothing downloads."""

import asyncio
from pathlib import Path

import pytest
from httpx import AsyncClient
from sqlalchemy import delete, select, text, update
from sqlalchemy.ext.asyncio import AsyncEngine, AsyncSession, async_sessionmaker

from radicle.folio.db.models import FolioChunk
from radicle.folio.services import rag
from radicle.platform.db.models import EmbeddingModel
from radicle.platform.services import embeddings
from radicle.platform.services.embedder import EmbedderUnavailable
from tests.conftest import Team, run_jobs
from tests.fake_embedder import DIMS, activate_fake, fake_models
from tests.integration.folio_helpers import API, METADATA
from tests.mcp.conftest import folio_mcp, payload

SMALL, BASE = embeddings.DEFAULT_MODEL, "multilingual-e5-base"
DOCS = {
    "Facturas": ("Cómo cobrar una factura vencida al cliente.", "PA"),
    "Jardín": ("Riego de las rosas del jardín en verano.", None),
}


@pytest.fixture(autouse=True)
def _fake(monkeypatch: pytest.MonkeyPatch, tmp_path: Path):  # type: ignore[no-untyped-def]
    with fake_models(monkeypatch, tmp_path):
        yield


async def _publish(client: AsyncClient, team: Team, title: str, md: str, project: str | None):  # type: ignore[no-untyped-def]
    i = team.instance.headers
    body = {"space": "docs", "kind": "page", "title": title}
    node = (await client.post(f"{API}/nodes", headers=i, json=body)).json()["id"]
    meta = METADATA | ({"docket_project": project} if project else {})
    draft = {"content_md": md, "metadata": meta}
    assert (await client.put(f"{API}/nodes/{node}/draft", headers=i, json=draft)).is_success
    assert (await client.post(f"{API}/nodes/{node}/publish", headers=i, json={})).is_success
    return node


@pytest.fixture
async def docs(client: AsyncClient, db: AsyncSession, team: Team) -> dict[str, str]:
    await activate_fake(db)
    i = team.instance.headers
    await client.post(f"{API}/spaces", headers=i, json={"key": "docs", "name": "Docs"})
    ids = {t: await _publish(client, team, t, md, p) for t, (md, p) in DOCS.items()}
    await run_jobs(db)
    await db.commit()  # a request that fails rolls back to here, not past the index
    return ids


async def _search(client: AsyncClient, team: Team, **params: str) -> list[dict]:
    r = await client.get(f"{API}/search", headers=team.instance.headers, params=params)
    assert r.status_code == 200, r.text
    return r.json()["items"]


async def test_publishing_embeds_with_the_local_model(
    client: AsyncClient, db: AsyncSession, team: Team, docs: dict[str, str]
) -> None:
    rows = list(await db.scalars(select(FolioChunk).where(FolioChunk.node_id == docs["Facturas"])))
    assert rows and all(c.embedding_model == SMALL and c.embedding_dims == DIMS for c in rows)
    assert rows[0].metadata_["project"] == "PA"
    index = text("SELECT count(*) FROM pg_indexes WHERE indexname = :name")
    assert await db.scalar(index, {"name": f"ix_folio_chunks_embedding_{DIMS}"}) == 1
    [both, *_] = await _search(client, team, q="factura vencida")
    assert both["title"] == "Facturas" and sorted(both["matched_by"]) == ["semantic", "text"]


async def test_jobs_that_write_at_once_do_not_wait_for_each_other(
    engine: AsyncEngine,
) -> None:
    patience = text("SET LOCAL lock_timeout = '2s'")
    writes = delete(FolioChunk).where(FolioChunk.id < 0)  # what a job locks, and no rows
    sessions = async_sessionmaker(engine)
    try:
        async with sessions() as one, sessions() as two:
            await two.execute(patience)
            await rag.ensure_index(one, 24)
            await one.execute(writes)
            other = asyncio.create_task(rag.ensure_index(two, 24))
            await asyncio.sleep(0.2)
            assert not other.done()  # it waits for the first one, which waits for nobody
            await one.commit()
            await one.execute(patience)
            await other
            await two.execute(writes)
            # Once it exists, a job doesn't stop for the ones that are writing.
            await rag.ensure_index(one, 24)
            await one.execute(writes)
    finally:
        async with engine.begin() as conn:
            await conn.execute(text("DROP INDEX IF EXISTS ix_folio_chunks_embedding_24"))


async def test_semantic_search_filters_by_project_and_model(
    client: AsyncClient, db: AsyncSession, team: Team, docs: dict[str, str]
) -> None:
    [first, *_] = await _search(client, team, q="factura vencida", mode="semantic")
    assert first["title"] == "Facturas" and first["matched_by"] == ["semantic"]
    hits = await _search(client, team, q="rosas", mode="semantic", project="pa")
    assert [h["title"] for h in hits] == ["Facturas"]  # the garden doc has no project

    # Vectors another model made are never compared with this one's.
    await db.execute(update(FolioChunk).values(embedding_model="another-model"))
    assert await _search(client, team, q="factura", mode="semantic") == []


async def test_switching_models_re_embeds_every_doc(
    client: AsyncClient, db: AsyncSession, team: Team, docs: dict[str, str]
) -> None:
    db.add(EmbeddingModel(model_id=BASE, state="ready"))
    await db.flush()
    url = f"/api/v1/admin/embeddings/{BASE}/activate"
    r = await client.post(url, headers=team.instance.headers)
    assert r.status_code == 200 and r.json()["embedded"]["done"] == 0
    assert rag.REEMBED_JOB in await run_jobs(db)
    assert set(await db.scalars(select(FolioChunk.embedding_model))) == {BASE}
    r = await client.get("/api/v1/admin/embeddings", headers=team.instance.headers)
    assert r.json()["embedded"]["done"] == r.json()["embedded"]["total"] > 0
    assert await rag.reembed_missing(db) == 0


async def test_a_broken_or_missing_model_falls_back_to_words(
    client: AsyncClient,
    db: AsyncSession,
    team: Team,
    docs: dict[str, str],
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    async def broken(texts: object) -> list[list[float]]:
        raise EmbedderUnavailable("The files of the model are missing.")

    current = await embeddings.active(db)
    assert current is not None
    monkeypatch.setattr(current, "embed_queries", broken)
    [first, *_] = await _search(client, team, q="factura")
    assert first["matched_by"] == ["text"]

    await embeddings.remove(db, SMALL)
    r = await client.get(
        f"{API}/search", headers=team.instance.headers, params={"q": "factura", "mode": "semantic"}
    )
    assert r.status_code == 422 and "Admin, Search models" in r.json()["detail"]


async def test_restricted_docs_stay_out_of_semantic_results(
    client: AsyncClient, db: AsyncSession, team: Team, docs: dict[str, str]
) -> None:
    only_me = {"view": [{"grantee_type": "user", "grantee": team.instance.handle}]}
    url = f"{API}/nodes/{docs['Facturas']}/restrictions"
    assert (await client.put(url, headers=team.instance.headers, json=only_me)).is_success
    await run_jobs(db)
    params = {"q": "factura vencida", "mode": "semantic", "project": "PA"}
    r = await client.get(f"{API}/search", headers=team.member.headers, params=params)
    assert r.status_code == 200 and r.json()["items"] == []


async def test_an_agent_gets_the_k_closest_docs_with_their_description(
    client: AsyncClient, team: Team, docs: dict[str, str]
) -> None:
    args = {"query": "factura vencida", "mode": "semantic", "project": "pa", "limit": 1}
    async with folio_mcp(client, team.agent) as folio:
        [hit] = payload(await folio.call_tool("search_docs", args))
        dated = args | {"published_to": "2001-01-01"}
        assert payload(await folio.call_tool("search_docs", dated)) == []
    assert hit["title"] == "Facturas" and hit["description"] == METADATA["description"]
    assert hit["matched_by"] == ["semantic"] and hit["score"] > 0


async def test_search_keeps_the_previous_model_while_the_next_re_embeds(
    client: AsyncClient, db: AsyncSession, team: Team, docs: dict[str, str]
) -> None:
    db.add(EmbeddingModel(model_id=BASE, state="ready"))
    await db.flush()
    await embeddings.activate(db, BASE, None)  # the re-embedding job hasn't run yet
    [first, *_] = await _search(client, team, q="factura vencida", mode="semantic")
    assert first["title"] == "Facturas"


async def test_trying_a_model_ranks_docs_by_description(
    client: AsyncClient, db: AsyncSession, team: Team, docs: dict[str, str]
) -> None:
    i, url = team.instance.headers, f"{API}/search/try"
    body = {"model": BASE, "q": "riego del jardín", "limit": 1}
    r = await client.post(url, headers=i, json=body)
    assert r.status_code == 409 and "Download it first" in r.json()["detail"]
    db.add(EmbeddingModel(model_id=BASE, state="ready"))
    await db.flush()
    r = await client.post(url, headers=i, json=body)
    assert r.status_code == 200, r.text
    [hit] = r.json()["items"]
    assert hit["title"] == "Jardín" and 0 < hit["score"] <= 1
    assert (await client.post(url, headers=team.member.headers, json=body)).status_code == 403
