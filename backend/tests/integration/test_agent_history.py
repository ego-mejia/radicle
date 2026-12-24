"""RAD-208: the skills an agent loads change from its page, and its history says who did it."""

from typing import Any

from httpx import AsyncClient

from tests.conftest import Actor, bearer_for_new_human, new_agent
from tests.integration.test_agent_folder import API, _ok, build_bolt
from tests.mcp.conftest import McpFor, error_text, payload
from tests.mcp.conftest import mcp_for as mcp_for


async def history(client: AsyncClient, actor: Actor, handle: str = "bolt") -> list[dict[str, Any]]:
    r = await client.get(f"{API}/agents/{handle}/history", headers=actor.headers)
    _ok(r)
    found: list[dict[str, Any]] = r.json()
    return found


async def test_a_skill_goes_in_and_out(client: AsyncClient, admin: Actor) -> None:
    await build_bolt(client, admin)
    url = f"{API}/skills/diagrams/agents/bolt"

    async def loads() -> tuple[bool, bool]:
        skill = (await client.get(f"{API}/skills/diagrams", headers=admin.headers)).json()
        folder = (await client.get(f"{API}/agents/bolt/folder", headers=admin.headers)).json()
        paths = [f["path"] for f in folder["files"]]
        return "bolt" in skill["agents"], "skills/diagrams/SKILL.md" in paths

    assert await loads() == (True, True)
    before = len(await history(client, admin))
    for _ in range(2):  # doing it twice is one change
        _ok(await client.delete(url, headers=admin.headers))
    assert await loads() == (False, False)
    _ok(await client.put(url, headers=admin.headers))
    assert await loads() == (True, True)
    added, removed, *rest = await history(client, admin)
    assert (added["what"], removed["what"]) == ("skill_added", "skill_removed")
    assert added["skill"] == removed["skill"] == "diagrams" and added["by"] == admin.handle
    assert len(rest) == before


async def test_everything_that_changes(client: AsyncClient, admin: Actor) -> None:
    await build_bolt(client, admin)
    user = f"{API}/users/bolt"
    for body in ({"is_active": False}, {"mcp_tools": ["whoami"]}, {"mcp_tools": ["whoami"]}):
        _ok(await client.patch(user, headers=admin.headers, json=body))
    _ok(await client.patch(f"{API}/agents/bolt", headers=admin.headers, json={"role": "QA"}))
    monica = await bearer_for_new_human(client, admin, "monica")
    found = await history(client, monica)
    said = [c["what"] for c in found]
    assert said[:3] == ["updated", "updated", "turned_off"], "saving the same is not a change"
    assert (found[0]["parts"], found[1]["parts"]) == (["role", "sprout"], ["mcp_tools"])
    assert said[-1] == "created" and {"prompt_proposed", "prompt_approved", "task_added"} < {*said}
    [task] = [c for c in found if c["what"] == "task_added"]
    assert task["task"] == "Check main"
    assert "email" not in str(found)


async def test_who_can(client: AsyncClient, admin: Actor, mcp_for: McpFor) -> None:
    bolt = await new_agent(client, admin, "bolt")
    r = await client.get(f"{API}/agents/nobody/history", headers=admin.headers)
    assert r.status_code == 404 and r.json()["type"].endswith("/agent_not_found")
    r = await client.get(f"{API}/agents/bolt/history", headers={"Authorization": "Bearer x"})
    assert r.status_code == 401
    async with mcp_for(bolt) as mcp:
        found = payload(await mcp.call_tool("get_agent_history", {"agent": "bolt"}))
        assert [c["what"] for c in found] == ["created"] and "skill" not in found[0]
        assert "agent" in error_text(await mcp.call_tool("get_agent_history", {"agent": "x"}))
