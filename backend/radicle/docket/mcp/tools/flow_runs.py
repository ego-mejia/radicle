"""Flow run tools (RAD-114, ADR 0055): your Claude reports where it is in a ticket's flow
and Radicle records it, hands the next stage to its agent and waits for people where the
flow says so. Radicle never runs an agent (ADR 0052)."""

from typing import Annotated, Any

from mcp.server.mcpserver import Context, MCPServer
from pydantic import Field

from radicle.docket.api.schemas.flow_runs import StageChange
from radicle.docket.mcp.tools.common import Key
from radicle.platform.mcp.api import api

NEXT = {
    "ready": "Call start_step, do what the brief asks, then finish_step.",
    "running": "Do what the brief asks, then finish_step (or ask_human if you need a person).",
    "asking": "It waits for a person to answer in To approve.",
    "review": "It waits for another agent to review it with review_step.",
    "approval": "It waits for a person to approve it in To approve.",
}


def _run(r: dict[str, Any]) -> dict[str, Any]:
    steps = r["steps"]
    open_step = steps[-1] if steps and r["status"] == "active" else None
    if r["status"] != "active":
        nxt = f"The run is {r['status']}."
    else:
        nxt = NEXT.get(open_step["status"] if open_step else "", "")
        if len(r["outcomes"]) > 1 and open_step and open_step["status"] in ("ready", "running"):
            nxt += f" Pass outcome, one of: {', '.join(r['outcomes'])}."
    keep = ("number", "stage", "status", "assignee", "notice", "outcome", "summary", "questions")
    return {
        "ticket": r["ticket"],
        "flow": r["flow"],
        "version": r["version"],
        "status": r["status"],
        "stage": r["stage"],
        "brief": r["brief"],
        "outcomes": r["outcomes"],
        "next": nxt,
        "steps": [{k: s[k] for k in keep} | {"decided_by": s["decided_by"]} for s in steps],
    }


def register(server: MCPServer) -> None:
    @server.tool()
    async def start_flow(
        ctx: Context,
        key: Key,
        flow: Annotated[str, Field(description="Flow slug")],
        changes: Annotated[
            dict[str, StageChange] | None,
            Field(description="By stage key: agent, skills or instructions, for this ticket only"),
        ] = None,
    ) -> dict[str, Any]:
        """Run a flow's published version on a ticket. Its first stage goes to that stage's
        agent (or the agent with its role); the brief says what the stage asks for."""
        said = {k: c.model_dump(exclude_unset=True) for k, c in (changes or {}).items()}
        async with api(ctx) as client:
            body = {"flow": flow, "changes": said}
            return _run(await client.call("POST", f"/tickets/{key}/flow-runs", json=body))

    @server.tool()
    async def get_flow_run(ctx: Context, key: Key) -> dict[str, Any] | None:
        """The ticket's current flow run (or its last one): each step, the current stage's
        brief and what to do next. None if the ticket never ran a flow."""
        async with api(ctx) as client:
            runs = await client.call("GET", f"/tickets/{key}/flow-runs")
        return _run(runs[0]) if runs else None

    @server.tool()
    async def start_step(ctx: Context, key: Key) -> dict[str, Any]:
        """Start the ticket's current stage. Agents take their own stages or unassigned
        ones."""
        async with api(ctx) as client:
            return _run(await client.call("POST", f"/tickets/{key}/flow-run/start-step"))

    @server.tool()
    async def finish_step(
        ctx: Context,
        key: Key,
        outcome: Annotated[
            str | None,
            Field(description="The way out (its condition or port) when there are several"),
        ] = None,
        summary: Annotated[str, Field(max_length=4000, description="What you delivered")] = "",
    ) -> dict[str, Any]:
        """Deliver the current stage. An automatic gate hands the next stage to its agent
        now; an agent gate waits for another agent's review; a human gate waits in To
        approve. A loop past its max_loops is refused: pick another outcome or ask_human."""
        body = {"outcome": outcome, "summary": summary}
        async with api(ctx) as client:
            return _run(
                await client.call("POST", f"/tickets/{key}/flow-run/finish-step", json=body)
            )

    @server.tool()
    async def ask_human(
        ctx: Context, key: Key, question: Annotated[str, Field(min_length=1, max_length=4000)]
    ) -> dict[str, Any]:
        """Ask a person something you need to go on. The stage waits in To approve until
        one answers; get_flow_run shows the answer."""
        async with api(ctx) as client:
            body = {"question": question}
            return _run(await client.call("POST", f"/tickets/{key}/flow-run/ask", json=body))

    @server.tool()
    async def review_step(
        ctx: Context,
        key: Key,
        approve: Annotated[bool, Field(description="False sends the stage back")] = True,
        note: Annotated[str, Field(max_length=2000)] = "",
    ) -> dict[str, Any]:
        """Review a stage another agent delivered (its gate is agent): approve it so the
        next stage opens, or send it back with a note. Human gates need a person."""
        body = {"approve": approve, "note": note}
        async with api(ctx) as client:
            return _run(await client.call("POST", f"/tickets/{key}/flow-run/decide", json=body))

    @server.tool()
    async def cancel_flow_run(ctx: Context, key: Key) -> dict[str, Any]:
        """Stop the ticket's flow run so it can start another."""
        async with api(ctx) as client:
            return _run(await client.call("POST", f"/tickets/{key}/flow-run/cancel"))
