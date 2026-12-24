"""RAD-190: the estimate tools over MCP."""

from httpx import AsyncClient

from tests.conftest import Team, new_ticket
from tests.mcp.conftest import McpFor, payload


async def test_an_agent_proposes_and_a_person_decides(
    client: AsyncClient, board: Team, mcp_for: McpFor
) -> None:
    key = (await new_ticket(client, board.member, estimate_hours=2))["key"]
    async with mcp_for(board.agent) as mcp:
        out = payload(await mcp.call_tool("get_calibrated_estimate", {"key": key}))
        assert (out["key"], out["agent_minutes"], out["source"]) == (key, 12, "starting")
        report = await mcp.call_tool(
            "get_report", {"type": "estimates", "project": "PA", "by": "area"}
        )
        assert payload(report)["summary"]["measured"] == 0
        change = {"key": key, "estimate_hours": 4, "reason": "Took twice as long."}
        assert payload(await mcp.call_tool("propose_estimate", change))["to_hours"] == 4
        denied = await mcp.call_tool("decide_estimate", {"key": key, "approve": True})
        assert denied.is_error
    async with mcp_for(board.member) as mcp:
        [item] = [
            i for i in payload(await mcp.call_tool("list_approvals")) if i["kind"] == "estimate"
        ]
        assert (item["ticket"], item["from_hours"], item["to_hours"]) == (key, 2, 4)
        done = payload(await mcp.call_tool("decide_estimate", {"key": key, "approve": True}))
        assert done["status"] == "approved"
        assert payload(await mcp.call_tool("get_ticket", {"key": key}))["estimate_hours"] == 4
