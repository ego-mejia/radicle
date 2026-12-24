"""Prompts of the Docket MCP: what a person picks in their client to start working."""

from typing import Annotated, Literal

from mcp.server.mcpserver import Context, MCPServer
from pydantic import Field

from radicle.platform.mcp.api import api


def register(server: MCPServer) -> None:
    @server.prompt(
        name="run_flow",
        title="Work on a ticket with a flow",
        description="The ticket, its steps, who does each one and where to wait for a person",
    )
    async def run_flow_prompt(
        ctx: Context,
        ticket: Annotated[str, Field(description="Ticket key, e.g. PA-4")],
        flow: Annotated[str, Field(description="Flow slug; list_flows has them")],
        lang: Annotated[Literal["en", "es"], Field(description="en or es")] = "en",
    ) -> str:
        async with api(ctx) as client:
            path = f"/flows/{flow}/prompt"
            made = await client.call("GET", path, params={"ticket": ticket, "lang": lang})
        return str(made["text"])
