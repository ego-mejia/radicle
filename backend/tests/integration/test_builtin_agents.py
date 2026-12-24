"""ADR 0056: the agents that come with Radicle reach every instance at startup, turned off."""

import logging
from dataclasses import replace
from pathlib import Path

import pytest
from httpx import AsyncClient
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from radicle.docket.core import mcp_catalog
from radicle.docket.db.models import AgentProfile, Skill, SkillAssignment, SkillVersion, User
from radicle.docket.services import builtin_agents
from radicle.docket.services.builtin_agents import AgentDefinition, CatalogError
from radicle.folio.mcp import catalog as folio_catalog
from radicle.platform import mcp_tools
from radicle.platform.db.session import dispose_engine
from radicle.platform.services import users
from tests.conftest import ADMIN_PASSWORD, Actor, new_agent

EXAMPLE = Path(__file__).resolve().parents[1] / "fixtures" / "builtin_agents"


@pytest.fixture
def catalog() -> list[AgentDefinition]:
    mcp_tools.register(mcp_catalog.CATALOG)
    mcp_tools.register(folio_catalog.CATALOG)
    return builtin_agents.load_catalog(EXAMPLE)


async def test_a_new_instance_gets_them_off_and_ready(
    client: AsyncClient, admin: Actor, db: AsyncSession, catalog: list[AgentDefinition]
) -> None:
    report = await builtin_agents.sync(db, catalog)
    assert (report.added, report.skipped) == (["example"], [])

    r = await client.get("/api/v1/agents/example", headers=admin.headers)
    assert r.status_code == 200, r.text
    agent = r.json()
    assert agent["is_active"] is False, "built-in agents arrive turned off"
    assert (agent["department"], agent["sprout"], agent["prompt_in_use"]) == (
        "Samples",
        "magnifier",
        1,
    )
    assert agent["mcp_tools"] == ["whoami", "get_ticket", "add_comment", "propose_prompt_version"]
    assert agent["tasks_enabled"] == 1 and agent["prompts_pending"] == 0

    [prompt] = (await client.get("/api/v1/agents/example/prompt-versions")).json()
    assert prompt["status"] == "approved" and prompt["note"].startswith("Comes with Radicle")
    assert prompt["body"].startswith("You are Example.")
    tasks = (await client.get("/api/v1/agents/example/tasks")).json()
    assert [(t["trigger"], t["enabled"]) for t in tasks] == [
        ("Every Monday, 9:00", True),
        ("When a ticket closes", False),
    ]
    [case] = (await client.get("/api/v1/agents/example/eval-cases")).json()
    assert case["name"] == "Blocked ticket"
    skill = (await client.get("/api/v1/skills/plain-notes")).json()
    assert skill["agents"] == ["example"]
    assert [v["status"] for v in skill["versions"]] == ["approved"]

    # The folder export_agent writes carries what the catalog brought.
    folder = (await client.get("/api/v1/agents/example/folder")).json()
    paths = {f["path"] for f in folder["files"]}
    assert {"skills/plain-notes/SKILL.md", "skills/plain-notes/references/example.md"} <= paths

    again = await builtin_agents.sync(db, catalog)
    assert (again.added, again.skipped, again.offered) == ([], [], []), "only what is missing"


async def test_a_taken_handle_is_left_alone(
    client: AsyncClient, admin: Actor, db: AsyncSession, catalog: list[AgentDefinition]
) -> None:
    await new_agent(client, admin, "example")
    report = await builtin_agents.sync(db, catalog)
    assert (report.added, report.skipped) == ([], ["example"])
    r = await client.get("/api/v1/agents/example", headers=admin.headers)
    assert r.json()["is_active"] is True and r.json()["prompt_in_use"] is None
    profile = await db.scalar(
        select(AgentProfile)
        .join(User, User.id == AgentProfile.user_id)
        .where(User.handle == "example")
    )
    assert profile is None or profile.builtin is None


async def test_agents_share_a_skill_and_keep_the_instance_one(
    client: AsyncClient, admin: Actor, db: AsyncSession, catalog: list[AgentDefinition]
) -> None:
    r = await client.post(
        "/api/v1/skills",
        headers=admin.headers,
        json={
            "slug": "plain-notes",
            "name": "Our notes",
            "files": [{"path": "SKILL.md", "content": "Ours"}],
        },
    )
    assert r.status_code == 201, r.text
    [example] = catalog
    twin = replace(example, key="twin", handle="twin", display_name="Twin")
    report = await builtin_agents.sync(db, [example, twin])
    assert report.added == ["example", "twin"]
    skill = await db.scalar(select(Skill).where(Skill.slug == "plain-notes"))
    assert skill is not None and skill.name == "Our notes", "the instance's skill is not replaced"
    versions = await db.scalar(
        select(func.count()).select_from(SkillVersion).where(SkillVersion.skill_id == skill.id)
    )
    assert versions == 1
    assigned = await db.scalar(
        select(func.count())
        .select_from(SkillAssignment)
        .where(SkillAssignment.skill_id == skill.id)
    )
    assert assigned == 2


async def test_setup_still_opens_when_the_agents_came_first(
    client: AsyncClient, db: AsyncSession, catalog: list[AgentDefinition]
) -> None:
    await builtin_agents.sync(db, catalog)
    assert (await client.get("/api/v1/setup/status")).json() == {"needs_setup": True}
    r = await client.post(
        "/api/v1/setup",
        json={
            "handle": "monica",
            "display_name": "Mónica",
            "email": "monica@example.com",
            "password": ADMIN_PASSWORD,
        },
    )
    assert r.status_code == 201, r.text
    assert (await client.get("/api/v1/setup/status")).json() == {"needs_setup": False}


async def test_the_mac_owner_gets_a_free_handle(
    db: AsyncSession, catalog: list[AgentDefinition]
) -> None:
    await builtin_agents.sync(db, catalog)
    owner, created = await users.desktop_owner(db, handle="example", display_name="Mónica")
    assert created and owner.handle == "example-2"


async def test_a_failed_start_is_logged_and_the_app_starts(
    monkeypatch: pytest.MonkeyPatch, caplog: pytest.LogCaptureFixture, database_url: str
) -> None:
    def broken() -> list[AgentDefinition]:
        raise CatalogError("Built-in agent 'example': prompt/PROMPT.md is missing")

    monkeypatch.setattr(builtin_agents, "load_catalog", broken)
    with caplog.at_level(logging.ERROR, logger=builtin_agents.__name__):
        await builtin_agents.sync_on_startup()
    assert "the next start retries" in caplog.text
    caplog.clear()
    monkeypatch.setattr(builtin_agents, "load_catalog", lambda: [])
    try:
        await builtin_agents.sync_on_startup()
    finally:
        await dispose_engine()  # its own engine, on this test's event loop
    assert not caplog.records
