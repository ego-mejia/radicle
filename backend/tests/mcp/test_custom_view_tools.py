"""Custom views over MCP (RAD-178): put one together, save it, open it by name, share it."""

from httpx import AsyncClient

from tests.conftest import Team, new_ticket
from tests.mcp.conftest import McpFor, error_text, payload

BLOCKS = [{"type": "tiles", "metrics": ["open", "closed"]}, {"type": "note", "text": "Hello"}]


async def test_from_the_chat_to_the_app(client: AsyncClient, board: Team, mcp_for: McpFor) -> None:
    await new_ticket(client, board.member)
    async with mcp_for(board.member) as mcp:
        tools = {t.name: t for t in (await mcp.list_tools()).tools}
        for name in ("compose_view", "show_view"):
            assert (tools[name].meta or {})["ui"]["resourceUri"] == "ui://radicle/view-blocks"
        draft = {"title": "Mi avance", "blocks": BLOCKS, "lang": "es"}
        made = payload(await mcp.call_tool("compose_view", draft))
        assert made["blocks"][0]["items"][0] == {
            "label": "Abiertos",
            "value": 1,
            "tone": "neutral",
        }
        assert made["spec"][0]["metrics"] == ["open", "closed"] and "id" not in made
        assert payload(await mcp.call_tool("list_views", {})) in ([], {"result": []})

        wrong = await mcp.call_tool("compose_view", {"title": "X", "blocks": [{"type": "gauge"}]})
        assert "there is no block 'gauge'. Blocks: tiles" in error_text(wrong)

        kept = payload(await mcp.call_tool("save_view", {"title": "Mi avance", "blocks": BLOCKS}))
        assert kept["mine"] and kept["owner"] == board.member.handle
        args = {"view": "mi avance", "range": "month", "query": "type = bug"}
        assert payload(await mcp.call_tool("update_view", args))["range"] == "month"
        shown = payload(await mcp.call_tool("show_view", {"view": "MI AVANCE"}))
        assert shown["id"] == kept["id"] and shown["blocks"][0]["items"][0]["value"] == 0
        cleared = payload(await mcp.call_tool("update_view", {"view": kept["id"], "query": ""}))
        assert cleared["title"] == "Mi avance"
        args = {"view": kept["id"], "projects": ["PA"], "people": [f"@{board.outsider.handle}"]}
        shared = payload(await mcp.call_tool("share_view", args))
        assert shared["shared_with"] == ["PA", f"@{board.outsider.handle}"]
    async with mcp_for(board.viewer) as mcp:
        assert payload(await mcp.call_tool("show_view", {"view": "Mi avance"}))["mine"] is False
        lost = error_text(await mcp.call_tool("show_view", {"view": "Otra"}))
        assert "You can open: Mi avance." in lost
