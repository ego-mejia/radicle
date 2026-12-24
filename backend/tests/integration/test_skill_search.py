"""Finding a skill by what it does (RAD-209, ADR 0080), with and without a search model."""

from collections.abc import Iterator
from pathlib import Path
from typing import Any

import pytest
from httpx import AsyncClient
from sqlalchemy import func, select, update
from sqlalchemy.ext.asyncio import AsyncSession

from radicle.docket.core import skill_packs
from radicle.docket.db.models import SkillVector
from radicle.platform.db.models import EmbeddingModel
from radicle.platform.services import embeddings
from radicle.platform.services.embedder import EmbedderUnavailable
from tests.conftest import Actor, bearer_for_new_human, run_jobs
from tests.fake_embedder import FakeEmbedder, activate_fake, fake_models
from tests.fake_github import FakeGitHub
from tests.mcp.conftest import McpFor, payload
from tests.mcp.conftest import mcp_for as mcp_for

API = "/api/v1"
ABOUT = {"tdd": "Writes the failing test first.", "scan": "Finds secrets in a repository."}


@pytest.fixture(autouse=True)
def packs(monkeypatch: pytest.MonkeyPatch) -> FakeGitHub:
    monkeypatch.setattr(skill_packs, "about", lambda _, slug: ABOUT[slug])
    return FakeGitHub().install(monkeypatch)


@pytest.fixture
def model(monkeypatch: pytest.MonkeyPatch, tmp_path: Path) -> Iterator[None]:
    with fake_models(monkeypatch, tmp_path):
        yield


async def new_skill(client: AsyncClient, admin: Actor, slug: str, about: str, text: str) -> None:
    files = [{"path": "SKILL.md", "content": f"# {slug}\n\n{text}\n"}]
    body = {"slug": slug, "name": slug, "description": about, "files": files}
    r = await client.post(f"{API}/skills", headers=admin.headers, json=body)
    assert r.status_code == 201, r.text


async def search(client: AsyncClient, who: Actor, q: str, **more: Any) -> dict[str, Any]:
    r = await client.get(f"{API}/skill-search", headers=who.headers, params={"q": q, **more})
    assert r.status_code == 200, r.text
    found: dict[str, Any] = r.json()
    return found


async def test_finds_by_words_here_and_in_packages(client: AsyncClient, admin: Actor) -> None:
    await new_skill(client, admin, "review-prs", "Reads a diff.", "Look for secrets it adds.")
    mona = await bearer_for_new_human(client, admin, "monica")
    found = await search(client, mona, "a skill that finds secrets")
    assert not found["by_meaning"] and not found["indexing"]
    scan, review = found["items"]
    assert (scan["slug"], scan["installed"], scan["pack"], scan["risk"]) == (
        "scan",
        False,
        "tools",
        "high",
    )
    assert scan["why"] == "scan. Finds secrets in a repository." and scan["likeness"] is None
    assert (review["slug"], review["installed"], review["pack"]) == ("review-prs", True, None)
    assert "secrets" in review["why"], "it is in the body, not in what it says of itself"
    assert (await search(client, mona, "nothing like this"))["items"] == []
    assert len((await search(client, mona, "secrets", limit=1))["items"]) == 1


async def test_an_installed_skill_comes_once(client: AsyncClient, admin: Actor) -> None:
    body = {"skills": ["tdd"]}
    r = await client.post(f"{API}/skill-packs/tools/install", headers=admin.headers, json=body)
    assert r.status_code == 201, r.text
    (tdd,) = (await search(client, admin, "tdd"))["items"]
    assert tdd["installed"] and tdd["approved_version"] == 1 and tdd["allowed"]
    assert (tdd["pack_name"], tdd["risk"]) == ("Tools", "low")


async def test_finds_by_meaning_with_a_model(
    client: AsyncClient, admin: Actor, db: AsyncSession, model: None
) -> None:
    await new_skill(client, admin, "review-prs", "Reads a diff.", "Say what the change breaks.")
    await activate_fake(db)
    first = await search(client, admin, "failing test")
    assert first["by_meaning"] and first["indexing"], "found by words while the worker reads them"
    assert first["items"][0]["slug"] == "tdd"
    await run_jobs(db)

    found = await search(client, admin, "the failing test")
    assert found["by_meaning"] and not found["indexing"]
    assert found["items"][0]["slug"] == "tdd" and found["items"][0]["likeness"] > 0.5
    assert len(found["items"]) == 3, "the least alike come last"

    # What changes is read again, and what is gone leaves the index.
    r = await client.post(f"{API}/skill-packs/tools/install", headers=admin.headers, json={})
    assert r.status_code == 201, r.text
    found = await search(client, admin, "failing test")
    assert found["indexing"] and found["items"][0]["slug"] == "tdd", "found while it is read again"
    assert found["items"][0]["installed"] and found["items"][0]["likeness"]
    await run_jobs(db)
    assert not (await search(client, admin, "failing test"))["indexing"]
    refs = set(await db.scalars(select(SkillVector.ref)))
    assert refs == {"review-prs", "tools/tdd", "tools/scan"}, "each one once"


async def test_without_the_model_again(
    client: AsyncClient,
    admin: Actor,
    db: AsyncSession,
    model: None,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    async def down(*_: object) -> list[list[float]]:
        raise EmbedderUnavailable("not running")

    await activate_fake(db)
    await search(client, admin, "secrets")
    with monkeypatch.context() as m:
        m.setattr(FakeEmbedder, "embed_passages", down)
        await run_jobs(db)
    assert (await search(client, admin, "secrets"))["indexing"], "it asks the worker again"
    await run_jobs(db)
    assert await db.scalar(select(func.count()).select_from(SkillVector))

    with monkeypatch.context() as m:
        m.setattr(FakeEmbedder, "embed_queries", down)
        found = await search(client, admin, "secrets")
    assert not found["by_meaning"] and [i["slug"] for i in found["items"]] == ["scan"]

    await db.execute(update(EmbeddingModel).values(active=False))
    for tell in embeddings.on_switch:
        await tell(db, None)
    await run_jobs(db)
    assert not await db.scalar(select(func.count()).select_from(SkillVector))


async def test_who_can_and_what_it_takes(client: AsyncClient, admin: Actor) -> None:
    for q in ("", "x", "x" * 301):
        r = await client.get(f"{API}/skill-search", headers=admin.headers, params={"q": q})
        assert r.status_code == 422, q
    client.cookies.clear()
    assert (await client.get(f"{API}/skill-search", params={"q": "tests"})).status_code == 401


async def test_over_mcp(client: AsyncClient, admin: Actor, mcp_for: McpFor) -> None:
    await new_skill(client, admin, "find-leaks", "Finds secrets in a log.", "Read the log.")
    mona = await bearer_for_new_human(client, admin, "monica")
    async with mcp_for(mona) as mcp:
        args = {"query": "finds secrets"}
        found = payload(await mcp.call_tool("search_skills", args))
        load = {s["slug"]: s["load"] for s in found["skills"]}
        assert "install_skill_pack, pack 'tools'" in load["scan"]
        assert "To approve" in load["find-leaks"], "nobody has approved it"
        await client.post(f"{API}/skill-packs/tools/install", headers=admin.headers, json={})
        found = payload(await mcp.call_tool("search_skills", {"query": "scan"}))
        assert "allow_skill" in found["skills"][0]["load"], "it came out high and is turned off"
        found = payload(await mcp.call_tool("search_skills", {"query": "tdd"}))
        assert found["skills"][0]["load"] == "get_skill with slug 'tdd'"
