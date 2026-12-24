"""The table of projects over MCP (RAD-188): read, save and share it."""

from httpx import AsyncClient

from tests.conftest import Team
from tests.integration.test_planning_overview import plan as plan  # the fixture
from tests.integration.test_planning_views import API, save
from tests.mcp.conftest import McpFor, error_text, payload
from tests.mcp.conftest import mcp_for as mcp_for  # the fixture


async def test_read_save_and_share(client: AsyncClient, plan: Team, mcp_for: McpFor) -> None:
    async with mcp_for(plan.agent) as mcp:
        table = payload(await mcp.call_tool("get_planning_table", {}))
        assert [r["project_key"] for r in table["rows"]] == ["PA"]
        none = await mcp.call_tool("get_planning_table", {"view": "Plan Q1"})
        assert "You can open: none yet" in error_text(none)

        rows = {"PA": {"end": "2026-12-20", "lead": "ana"}}
        saved = payload(
            await mcp.call_tool("save_planning_view", {"name": "Plan Q1", "rows": rows})
        )
        assert saved["rows"][0]["lead"] == "ana" and saved["rows"][0]["typed"] == ["end"]
        args = {"view": "plan q1", "name": "Plan del trimestre", "columns": ["lead", "end"]}
        changed = payload(await mcp.call_tool("save_planning_view", args))
        assert changed["id"] == saved["id"] and changed["columns"] == ["lead", "end"]
        assert changed["rows"][0]["end"] == "2026-12-20"

        args = {"view": saved["id"], "people": [{"name": "luis", "can_edit": True}]}
        shared = payload(await mcp.call_tool("share_planning_view", args))
        assert shared["shared_with"] == [{"kind": "user", "name": "luis", "can_edit": True}]
        views = payload(await mcp.call_tool("list_planning_views", {}))
        assert [v["name"] for v in views] == ["Plan del trimestre"]
    mine = (await client.get(f"{API}/views", headers=plan.member.headers)).json()["items"]
    assert [(v["name"], v["can_edit"]) for v in mine] == [("Plan del trimestre", True)]


async def test_what_it_refuses(client: AsyncClient, plan: Team, mcp_for: McpFor) -> None:
    theirs = await save(client, plan.instance)
    async with mcp_for(plan.agent) as mcp:
        for tool in ("get_planning_table", "share_planning_view"):
            hidden = await mcp.call_tool(tool, {"view": theirs["id"]})
            assert "No saved view is called" in error_text(hidden)
        wrong = {"name": "X", "projects": ["PC"]}
        assert "You can't see PC" in error_text(await mcp.call_tool("save_planning_view", wrong))
        for _ in range(2):
            await mcp.call_tool("save_planning_view", {"name": "Igual"})
        both = await mcp.call_tool("get_planning_table", {"view": "igual"})
        assert "Several views are called" in error_text(both)
        url = f"{API}/views/{theirs['id']}/shares"
        people = {"people": [{"name": "agent-backend"}]}
        await client.put(url, headers=plan.instance.headers, json=people)
        args = {"view": theirs["id"], "people": []}
        assert "Only" in error_text(await mcp.call_tool("share_planning_view", args))
