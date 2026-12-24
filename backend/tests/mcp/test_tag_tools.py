"""The tag catalog over MCP: import it, read it with its rules, and the errors."""

from httpx import AsyncClient

from tests.conftest import Team, new_ticket
from tests.mcp.conftest import McpFor, error_text, payload

CATALOG = [
    {"tag": "quick-fix", "description": "Arreglo chico", "rules": ["sin cambio de diseño"]},
    {"tag": "simple", "description": "Hasta 4 h", "rules": ["estimate_hours <= 4"]},
]


async def test_tag_catalog_round_trip(client: AsyncClient, board: Team, mcp_for: McpFor) -> None:
    async with mcp_for(board.admin) as mcp:
        empty = payload(await mcp.call_tool("get_tag_catalog", {"project": "PA"}))
        assert empty["tags"] == [] and "no tag catalog" in empty["how_to_use"]
        result = payload(
            await mcp.call_tool("set_tag_catalog", {"project": "PA", "entries": CATALOG})
        )
        assert [t["tag"] for t in result["tags"]] == ["quick-fix", "simple"]
        result = payload(
            await mcp.call_tool(
                "set_tag_catalog",
                {"project": "PA", "entries": [{"tag": "infra"}], "mode": "merge"},
            )
        )
        assert [t["tag"] for t in result["tags"]] == ["quick-fix", "simple", "infra"]
    await new_ticket(client, board.member, title="Corto", estimate_hours=2, tags=["infra"])
    async with mcp_for(board.agent) as mcp:
        catalog = payload(
            await mcp.call_tool("get_tag_catalog", {"project": "PA", "ticket": "PA-1"})
        )
        assert catalog["tags"][1] == {
            "tag": "simple",
            "description": "Hasta 4 h",
            "rules": [{"text": "estimate_hours <= 4", "checked": True}],
            "from": "project",
            "tickets": 0,
        }
        assert catalog["tags"][2]["tickets"] == 1
        assert catalog["suggested_for_ticket"] == {"key": "PA-1", "tags": ["simple"]}
        assert "checked=true" in catalog["how_to_use"]
        project = payload(await mcp.call_tool("get_project", {"project": "PA"}))
        assert project["tag_catalog"][0] == CATALOG[0]


async def test_tag_catalog_errors(board: Team, mcp_for: McpFor) -> None:
    async with mcp_for(board.agent) as mcp:
        denied = error_text(
            await mcp.call_tool("set_tag_catalog", {"project": "PA", "entries": []})
        )
        assert "permission" in denied.lower() or "admin" in denied.lower()
        missing = error_text(await mcp.call_tool("get_tag_catalog", {"project": "ZZ"}))
        assert "ZZ" in missing
        gone = error_text(
            await mcp.call_tool("get_tag_catalog", {"project": "PA", "ticket": "PA-9"})
        )
        assert "not found" in gone
    async with mcp_for(board.admin) as mcp:
        bad = error_text(
            await mcp.call_tool("set_tag_catalog", {"project": "PA", "entries": [{"tag": "A B"}]})
        )
        assert "Invalid tag 'A B'" in bad
