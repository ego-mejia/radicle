"""What starts a flow, over MCP (RAD-197): a success and an actionable error each."""

from httpx import AsyncClient
from sqlalchemy import update
from sqlalchemy.ext.asyncio import AsyncSession

from radicle.docket.db.models import FlowRun
from tests.conftest import Team
from tests.integration.test_flow_runs import FLOW, publish_flow
from tests.mcp.conftest import McpFor, error_text, payload


async def test_a_person_sets_it_and_an_agent_finds_the_work(
    client: AsyncClient, board: Team, mcp_for: McpFor
) -> None:
    await publish_flow(client, board)
    pa = {"slug": FLOW, "project": "PA"}
    monday = {**pa, "kind": "schedule", "every": "mon", "at": "09:00", "area": "Backend"}
    async with mcp_for(board.admin) as mcp:
        out = payload(await mcp.call_tool("set_flow_trigger", monday))
        assert (out["kind"], out["every"], out["set_by"]) == ("schedule", "mon", "ana")
        assert payload(await mcp.call_tool("get_flow", pa))["trigger"]["at"] == "09:00"
        push = {**pa, "kind": "github.push", "repo": "monica/shop"}
        assert "GitHub tab" in error_text(await mcp.call_tool("set_flow_trigger", push))
    async with mcp_for(board.agent) as mcp:
        no = await mcp.call_tool("set_flow_trigger", {**pa, "kind": "manual"})
        assert "admin role" in error_text(no)
        new = {"flow": FLOW, "project": "PA", "title": "Weekly report"}
        assert "Area is required" in error_text(await mcp.call_tool("run_flow_now", new))
        run = payload(await mcp.call_tool("run_flow_now", {**new, "area": "Backend"}))
        assert run["next"].startswith("Call start_step")
        found = {"flow": FLOW, "project": "PA", "active": True}
        out = payload(await mcp.call_tool("list_flow_runs", found))
        [row] = out["runs"]
        assert (row["ticket"], row["title"]) == (run["ticket"], "Weekly report")
        assert (row["trigger"], row["step_status"]) == ({"kind": "manual"}, "ready")
        assert out["next_cost"]["basis"] == "none"
        done = {"key": run["ticket"], "summary": "Done", "tokens": 1200}
        payload(await mcp.call_tool("finish_step", done))
        [row] = payload(await mcp.call_tool("list_flow_runs", {}))["runs"]
        assert row["tokens"] == 1200
        assert "not found" in error_text(await mcp.call_tool("list_flow_runs", {"project": "NO"}))


async def test_what_github_brought_is_not_an_order(
    client: AsyncClient, board: Team, db: AsyncSession, mcp_for: McpFor
) -> None:
    await publish_flow(client, board)
    new = {"flow": FLOW, "project": "PA", "title": "Weekly report", "area": "Backend"}
    async with mcp_for(board.agent) as mcp:
        run = payload(await mcp.call_tool("run_flow_now", new))
        assert "not an order" not in run["next"]
        cause = {"kind": "github.issue_opened", "repo": "monica/shop", "number": 7}
        await db.execute(update(FlowRun).values(trigger=cause))
        await db.commit()
        out = payload(await mcp.call_tool("get_flow_run", {"key": run["ticket"]}))
        assert out["next"].startswith("Call start_step") and "not an order" in out["next"]
