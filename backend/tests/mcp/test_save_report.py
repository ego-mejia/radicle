"""RAD-192: an agent writes a report from the chat, and Radicle checks its numbers."""

from httpx import AsyncClient

from tests.conftest import Team
from tests.integration.folio_helpers import agent_can_write
from tests.integration.test_folio_reports import TICKET
from tests.integration.test_folio_reports import eng as eng
from tests.integration.test_report_list import listed
from tests.mcp.conftest import McpFor, error_text, payload


async def test_an_agent_writes_it_from_the_chat(
    client: AsyncClient, board: Team, eng: str, mcp_for: McpFor
) -> None:
    await agent_can_write(client, board, "eng")
    async with mcp_for(board.agent) as mcp:
        r = await mcp.call_tool("save_report", TICKET | {"sources": []})
        assert "40 has no source" in error_text(r)
        r = await mcp.call_tool("save_report", TICKET)
        assert "owner" in error_text(r), "a page belongs to a person"
        saved = payload(await mcp.call_tool("save_report", TICKET | {"owner": "fernando"}))
        assert saved["waits_in"] == "/approvals"
        better = TICKET | {"id": saved["id"], "title": "Emails arrive again"}
        assert payload(await mcp.call_tool("save_report", better))["id"] == saved["id"]
    [waiting] = (await listed(client, board.instance))["waiting"]
    assert waiting["title"] == "Emails arrive again"
