"""list_view_blocks and the schemas resource (RAD-177): agents read the UI kit over MCP."""

import json

from httpx import AsyncClient

from radicle.platform.services import view_blocks
from tests.conftest import Team
from tests.mcp.conftest import McpFor, error_text, payload


async def test_agent_reads_the_kit(mcp_for: McpFor, board: Team) -> None:
    async with mcp_for(board.agent) as mcp:
        kit = payload(await mcp.call_tool("list_view_blocks", {}))
        assert [b["id"] for b in kit["items"]] == list(view_blocks.IDS)
        assert all(b["schema"] and b["example"] for b in kit["items"])
        charts = payload(await mcp.call_tool("list_view_blocks", {"group": "charts", "lang": "es"}))
        assert [b["id"] for b in charts["items"]] == ["bars", "line", "barlist"]
        schemas = (await mcp.read_resource("radicle://view-blocks/schemas")).contents[0]
        found = json.loads(schemas.text)  # type: ignore[union-attr]
        assert list(found) == list(view_blocks.IDS)
        assert found["tabs"]["properties"]["type"]["const"] == "tabs"


async def test_agent_reads_the_kit_with_a_projects_data(mcp_for: McpFor, board: Team) -> None:
    async with mcp_for(board.agent) as mcp:
        kit = payload(await mcp.call_tool("list_view_blocks", {"project": "PA", "group": "flows"}))
        ids = ["stepper", "tree", "diff", "pipeline", "waves", "branches"]
        assert [b["id"] for b in kit["items"]] == ids
        assert all(b["prompt"] and b["tool"] for b in kit["items"])
        refused = await mcp.call_tool("list_view_blocks", {"project": "NOPE"})
        assert "NOPE" in error_text(refused)


async def test_unknown_block_is_an_error(mcp_for: McpFor, board: Team) -> None:
    async with mcp_for(board.agent) as mcp:
        refused = await mcp.call_tool("list_view_blocks", {"block": "chart"})
        assert "Unknown block 'chart'" in error_text(refused)


async def test_a_limited_agent_cannot_call_it(
    client: AsyncClient, mcp_for: McpFor, board: Team
) -> None:
    r = await client.patch(
        f"/api/v1/users/{board.agent.handle}",
        headers=board.instance.headers,
        json={"mcp_tools": ["whoami"]},
    )
    assert r.status_code == 200, r.text
    async with mcp_for(board.agent) as mcp:
        assert "list_view_blocks" not in {t.name for t in (await mcp.list_tools()).tools}
        refused = await mcp.call_tool("list_view_blocks", {})
        assert "'list_view_blocks' tool is turned off" in error_text(refused)


async def test_hosts_draw_the_result_as_the_catalog(mcp_for: McpFor, board: Team) -> None:
    async with mcp_for(board.agent) as mcp:
        tool = next(t for t in (await mcp.list_tools()).tools if t.name == "list_view_blocks")
        assert tool.meta is not None
        assert tool.meta["ui"]["resourceUri"] == "ui://radicle/view-blocks"
        view = (await mcp.read_resource("ui://radicle/view-blocks")).contents[0]
        assert view.mime_type == "text/html;profile=mcp-app"
        assert "pnpm build" in view.text  # type: ignore[union-attr]  # tests run unbuilt
