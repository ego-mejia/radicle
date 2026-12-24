"""RAD-212: your Claude writes the plan of a milestone, and runs it once you validate it."""

from httpx import AsyncClient

from tests.conftest import Team
from tests.integration.folio_helpers import agent_can_write
from tests.integration.test_milestone_plans import TEXT, validate
from tests.integration.test_milestone_plans import eng as eng
from tests.mcp.conftest import McpFor, error_text, payload

WHERE = {"project": "pa", "milestone": "V1"}


async def test_written_validated_and_ready_to_run(
    client: AsyncClient, board: Team, eng: str, mcp_for: McpFor
) -> None:
    await agent_can_write(client, board, "eng")
    async with mcp_for(board.agent) as mcp:
        none = payload(await mcp.call_tool("get_milestone_plan", WHERE))
        assert none["state"] == "none" and "how_to_run" not in none
        body = WHERE | {"content_md": TEXT, "language": "es"}
        r = await mcp.call_tool("save_milestone_plan", body)
        assert "owner" in error_text(r), "a page belongs to a person"
        saved = payload(await mcp.call_tool("save_milestone_plan", body | {"owner": "fernando"}))
        assert saved["state"] == "draft"
        assert saved["open"].endswith("/p/PA/milestones/V1?tab=plan")
        mine = payload(await mcp.call_tool("get_milestone_plan", WHERE))
        assert mine["waits_in_to_approve"] and "how_to_run" not in mine
        assert "nadie pierda correos" in mine["content_md"] and "changes_md" not in mine
        await validate(client, board)
        # Then it says how to carry it out, and a change waits apart.
        better = body | {"content_md": f"{TEXT}\n2. Con reintentos.", "note": "Reintentos"}
        await mcp.call_tool("save_milestone_plan", better)
        plan = payload(await mcp.call_tool("get_milestone_plan", WHERE | {"language": "es"}))
        assert plan["state"] == "validated" and plan["validated"]["number"] == 1
        assert plan["how_to_run"].startswith("Ejecuta el plan del milestone V1")
        assert "reintentos" in plan["changes_md"] and "reintentos" not in plan["content_md"]
        r = await mcp.call_tool("get_milestone_plan", WHERE | {"milestone": "V7"})
        assert "Milestone V7 not found" in error_text(r)
