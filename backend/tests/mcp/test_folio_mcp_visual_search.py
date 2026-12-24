"""Finding, reading and saving visuals over MCP (RAD-204, ADR 0076)."""

from httpx import AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession

from tests.conftest import Team, run_jobs
from tests.integration.folio_helpers import API, agent_can_write, publish
from tests.mcp.conftest import McpFor, error_text, folio_mcp, payload

PAGE = """```mermaid{caption="Servicios en Docker" description="API y Postgres" tags=docker}
flowchart LR
  api[API] --> db[Postgres]
```
"""


async def test_an_agent_finds_reads_and_saves_them(
    client: AsyncClient, db: AsyncSession, team: Team, mcp_for: McpFor
) -> None:
    i = team.instance.headers
    await client.post(f"{API}/spaces", headers=i, json={"key": "docs", "name": "Docs"})
    body = {"space": "docs", "kind": "page", "title": "Infraestructura"}
    node = (await client.post(f"{API}/nodes", headers=i, json=body)).json()["id"]
    await publish(client, team, node, PAGE)
    await run_jobs(db)
    await agent_can_write(client, team, "docs")
    # The same tools on /mcp, where most chats connect.
    async with mcp_for(team.agent) as radicle:
        out = payload(await radicle.call_tool("search_visuals", {"q": "servicios docker"}))
        [block] = out["blocks"]
        card = block["items"][0]
        assert block["type"] == "visuals" and card["title"] == "Servicios en Docker"
        assert card["url"].startswith("http") and "block" not in card
        tool = next(t for t in (await radicle.list_tools()).tools if t.name == "search_visuals")
        assert (tool.meta or {})["ui"]["resourceUri"] == "ui://radicle/view-blocks"
        none = payload(await radicle.call_tool("search_visuals", {"q": "jirafa"}))
        assert none["blocks"][0]["type"] == "note"
    async with folio_mcp(client, team.agent) as folio:
        found = payload(await folio.call_tool("get_visual", {"id": card["id"]}))
        assert found["block"]["attrs"]["source"].startswith("flowchart LR")
        assert (await folio.read_resource("ui://radicle/view-blocks")).contents
        sent = {
            "space": "docs",
            "title": "Pasos del pedido",
            "description": "Los pasos de un pedido desde que entra hasta que sale de la bodega.",
            "code": "```mermaid\nflowchart LR; Entra-->Sale\n```",
            "tags": ["pedidos"],
        }
        missing = await folio.call_tool("save_visual", sent)
        assert missing.is_error and "owner" in error_text(missing)
        saved = payload(await folio.call_tool("save_visual", sent | {"owner": "fernando"}))
        assert saved["status"] == "waiting for approval"
