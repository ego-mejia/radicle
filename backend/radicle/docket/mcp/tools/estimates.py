"""Estimate tools (RAD-190, ADR 0069): what closed tickets say about an estimate, and new ones
that wait for a person in To approve."""

from typing import Annotated, Any

from mcp.server.mcpserver import Context, MCPServer
from pydantic import Field

from radicle.docket.mcp.tools.common import Key
from radicle.platform.mcp.api import api


def register(server: MCPServer) -> None:
    @server.tool()
    async def get_calibrated_estimate(ctx: Context, key: Key) -> dict[str, Any]:
        """A ticket's estimate in minutes with agents (likely and up to), from what closed
        tickets took, plus closed tickets like it and the estimate to propose, if any. For
        whole areas or types, use get_report with type=estimates."""
        async with api(ctx) as client:
            out: dict[str, Any] = await client.call("GET", f"/tickets/{key}/calibrated-estimate")
        return {"key": key, **out}

    @server.tool()
    async def propose_estimate(
        ctx: Context,
        key: Key,
        estimate_hours: Annotated[float, Field(gt=0, description="In hours of hand work")],
        reason: Annotated[
            str,
            Field(max_length=1000, description="Why, with the closed tickets that show it"),
        ],
    ) -> dict[str, Any]:
        """Propose another estimate for an open ticket. It waits in To approve; until a person
        approves it the ticket keeps its own. Replaces the one that was waiting."""
        async with api(ctx) as client:
            out: dict[str, Any] = await client.call(
                "POST",
                f"/tickets/{key}/estimate-proposal",
                json={"estimate_hours": estimate_hours, "reason": reason},
            )
        return out

    @server.tool()
    async def decide_estimate(ctx: Context, key: Key, approve: bool) -> dict[str, Any]:
        """Approve or reject the estimate proposed for a ticket, only when the person asks you
        to. Approving changes the ticket's estimate and its minutes with agents."""
        async with api(ctx) as client:
            out: dict[str, Any] = await client.call(
                "POST", f"/tickets/{key}/estimate-proposal/decide", json={"approve": approve}
            )
        return out
