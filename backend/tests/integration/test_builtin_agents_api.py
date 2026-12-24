"""ADR 0056: built-in agents keep to reading, commenting and proposing, and a newer catalog
only proposes."""

from dataclasses import replace
from pathlib import Path

import pytest
from httpx import AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession

from radicle.docket.core import mcp_catalog
from radicle.docket.services import builtin_agents
from radicle.docket.services.builtin_agents import AgentDefinition, BuiltinSkill
from radicle.folio.mcp import catalog as folio_catalog
from radicle.platform import mcp_tools
from tests.conftest import Actor, bearer_for_new_human, new_agent

EXAMPLE = Path(__file__).resolve().parents[1] / "fixtures" / "builtin_agents"


@pytest.fixture
async def example(db: AsyncSession, admin: Actor) -> AgentDefinition:
    mcp_tools.register(mcp_catalog.CATALOG)
    mcp_tools.register(folio_catalog.CATALOG)
    [definition] = builtin_agents.load_catalog(EXAMPLE)
    await builtin_agents.sync(db, [definition])
    return definition


async def test_agents_say_which_came_with_radicle(
    client: AsyncClient, admin: Actor, example: AgentDefinition
) -> None:
    await new_agent(client, admin, "bolt")
    mona = await bearer_for_new_human(client, admin, "monica")
    r = await client.get("/api/v1/agents", headers=mona.headers)
    assert r.status_code == 200
    assert {a["handle"]: a["builtin"] for a in r.json()} == {"bolt": False, "example": True}


async def test_turned_on_and_off_in_one_call(
    client: AsyncClient, admin: Actor, example: AgentDefinition
) -> None:
    r = await client.patch("/api/v1/users/example", headers=admin.headers, json={"is_active": True})
    assert r.status_code == 200, r.text
    assert (await client.get("/api/v1/agents/example")).json()["is_active"] is True
    r = await client.patch(
        "/api/v1/users/example", headers=admin.headers, json={"is_active": False}
    )
    assert (await client.get("/api/v1/agents/example")).json()["is_active"] is False


async def test_their_tools_only_read_comment_and_propose(
    client: AsyncClient, admin: Actor, example: AgentDefinition
) -> None:
    url = "/api/v1/users/example"
    r = await client.patch(url, headers=admin.headers, json={"mcp_tools": ["whoami", "get_ticket"]})
    assert r.status_code == 200, r.text
    assert r.json()["mcp_tools"] == ["whoami", "get_ticket"], "an admin may take tools away"

    r = await client.patch(
        url, headers=admin.headers, json={"mcp_tools": ["get_ticket", "create_ticket"]}
    )
    assert r.status_code == 422 and r.json()["type"].endswith("/builtin_agent_tools")
    assert "remove create_ticket" in r.json()["detail"]
    r = await client.patch(url, headers=admin.headers, json={"mcp_tools": None})
    assert r.status_code == 422 and "one by one" in r.json()["detail"]
    r = await client.patch(url, headers=admin.headers, json={"mcp_tools": ["made_up"]})
    assert r.json()["type"].endswith("/unknown_mcp_tool"), "unknown names say so first"
    agent = (await client.get("/api/v1/agents/example")).json()
    assert agent["mcp_tools"] == ["whoami", "get_ticket"], "a refused change changes nothing"

    await new_agent(client, admin, "bolt")
    r = await client.patch(
        "/api/v1/users/bolt", headers=admin.headers, json={"mcp_tools": ["create_ticket"]}
    )
    assert r.status_code == 200, "agents people create keep any tool"


async def test_only_instance_admins_change_them(
    client: AsyncClient, admin: Actor, example: AgentDefinition
) -> None:
    mona = await bearer_for_new_human(client, admin, "monica")
    r = await client.patch("/api/v1/users/example", headers=mona.headers, json={"is_active": True})
    assert r.status_code == 403
    r = await client.patch(
        "/api/v1/users/example", headers=mona.headers, json={"mcp_tools": ["whoami"]}
    )
    assert r.status_code == 403


async def test_a_newer_catalog_waits_in_to_approve(
    client: AsyncClient, admin: Actor, db: AsyncSession, example: AgentDefinition
) -> None:
    [notes] = example.skills
    files = ({"path": "SKILL.md", "content": "Two sentences at most."},)
    extra = BuiltinSkill("ticket-links", "Ticket links", "", "", files)
    newer = replace(
        example, prompt="You are Example, version two.", skills=(replace(notes, files=files), extra)
    )
    report = await builtin_agents.sync(db, [newer])
    assert (report.added, report.offered) == ([], ["example"])

    agent = (await client.get("/api/v1/agents/example", headers=admin.headers)).json()
    assert (agent["prompt_in_use"], agent["prompts_pending"]) == (1, 1), "v1 stays in use"
    proposed = (await client.get("/api/v1/agents/example/prompt-versions")).json()[0]
    assert (proposed["number"], proposed["status"], proposed["proposed_by"]) == (
        2,
        "proposed",
        None,
    )
    assert proposed["note"].startswith("Radicle ")
    skill = (await client.get("/api/v1/skills/plain-notes")).json()
    assert (skill["approved_version"], skill["latest"]["status"]) == (1, "in_review")
    new_skill = (await client.get("/api/v1/skills/ticket-links")).json()
    assert new_skill["approved_version"] is None and new_skill["agents"] == ["example"]

    r = await client.post("/api/v1/agents/example/prompt-versions/2/reject", headers=admin.headers)
    assert r.status_code == 200, r.text
    again = await builtin_agents.sync(db, [newer])
    assert again.offered == [], "what a person already decided is not offered again"
    back = await builtin_agents.sync(db, [example])
    assert back.offered == [], "the shipped text the instance already had is not offered"
