"""A milestone's waves over MCP: drawn in the chat with the UI kit, and moved by the agent."""

from httpx import AsyncClient

from tests.conftest import Team, new_ticket
from tests.mcp.conftest import McpFor, error_text, payload


async def test_waves_with_their_view_and_a_move(
    client: AsyncClient, board: Team, mcp_for: McpFor
) -> None:
    ticket = await new_ticket(client, board.member, milestone="V1", agent_minutes=20)
    async with mcp_for(board.member) as mcp:
        tools = {t.name: t for t in (await mcp.list_tools()).tools}
        meta = tools["get_milestone_waves"].meta or {}
        assert meta["ui"]["resourceUri"] == "ui://radicle/view-blocks"
        plan = {"project": "PA", "milestone": "V1"}
        out = payload(await mcp.call_tool("get_milestone_waves", plan))
        assert out["title"] == "PA · V1" and out["current"] == 1
        assert [b["type"] for b in out["blocks"]] == ["tiles", "tabs"]
        [found] = out["waves"][0]["tickets"]
        assert found["key"] == ticket["key"]
        move = {"key": found["key"], "expected_version": found["version"], "changes": {"wave": 2}}
        await mcp.call_tool("update_ticket", move)
        assert payload(await mcp.call_tool("get_milestone_waves", plan))["current"] == 2
        wrong = await mcp.call_tool("get_milestone_waves", {**plan, "milestone": "V9"})
        assert "V9" in error_text(wrong)


async def test_a_plan_makes_its_tickets(client: AsyncClient, board: Team, mcp_for: McpFor) -> None:
    async with mcp_for(board.member) as mcp:
        plan = {"project": "PA", "milestone": "V1"}
        rows = [
            {"title": "Save the theme", "area": "Backend", "agent_minutes": 20},
            {"title": "Check the theme", "area": "Backend", "parallel": True},
            {"title": "Clean up", "area": "Backend", "description": "- [ ] Gone"},
        ]
        made = payload(await mcp.call_tool("plan_tickets", {**plan, "tickets": rows}))["tickets"]
        a, b, c = (t["key"] for t in made)
        assert [t["wave"] for t in made] == [1, 1, 2] and made[2]["blocked_by"] == [a, b]
        found = payload(await mcp.call_tool("get_milestone_waves", plan))
        last = found["waves"][1]["tickets"][0]
        assert last["key"] == c and last["flow"] is None
        ticket = payload(await mcp.call_tool("get_ticket", {"key": c}))
        assert [i["text"] for i in ticket["checklist"]] == ["Gone"]
        wrong = await mcp.call_tool("plan_tickets", {**plan, "tickets": [{"title": "No area"}]})
        assert "Ticket 1 of the plan (No area): Area" in error_text(wrong)
