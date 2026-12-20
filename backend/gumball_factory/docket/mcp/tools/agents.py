"""Agent tools: what waits for approval, an agent's prompt and its versions, its standing tasks."""

from typing import Annotated, Any

from mcp.server.mcpserver import Context, MCPServer
from pydantic import Field

from gumball_factory.platform.mcp.api import api

Agent = Annotated[str, Field(description="Agent handle, e.g. bolt")]
Number = Annotated[int, Field(ge=1, description="Version number, e.g. 3")]


def _version(v: dict[str, Any], *, body: bool = False) -> dict[str, Any]:
    out = {
        "number": v["number"],
        "status": v["status"],
        "note": v["note"],
        "proposed_by": v["proposed_by"],
        "decided_by": v["decided_by"],
        "created_at": v["created_at"],
    }
    if body:
        out["body"] = v["body"]
    return out


def register(server: MCPServer) -> None:
    @server.tool()
    async def list_approvals(ctx: Context) -> list[dict[str, Any]]:
        """What waits for a person to approve: proposed prompt versions and skill versions in
        review, newest first. Docs pages sent for approval are on Folio's server."""
        items: list[dict[str, Any]] = []
        async with api(ctx) as client:
            for agent in await client.call("GET", "/agents"):
                if not agent["prompts_pending"]:
                    continue
                for v in await client.call("GET", f"/agents/{agent['handle']}/prompt-versions"):
                    if v["status"] == "proposed":
                        items.append(
                            {
                                "kind": "prompt",
                                "agent": agent["handle"],
                                "number": v["number"],
                                "note": v["note"],
                                "by": v["proposed_by"],
                                "at": v["created_at"],
                            }
                        )
            for skill in await client.call("GET", "/skills"):
                latest = skill["latest"]
                if latest and latest["status"] == "in_review":
                    items.append(
                        {
                            "kind": "skill",
                            "skill": skill["slug"],
                            "number": latest["number"],
                            "note": latest["note"],
                            "by": latest["created_by"],
                            "at": latest["created_at"],
                            "tests": f"{latest['tests_passed']}/{latest['tests_total']}"
                            if latest["tests_total"] is not None
                            else None,
                        }
                    )
        return sorted(items, key=lambda i: str(i["at"]), reverse=True)

    @server.tool()
    async def get_prompt(ctx: Context, agent: Agent) -> dict[str, Any]:
        """An agent's prompt in use (the newest approved version) and every version's state.
        Pass the body you change to propose_prompt_version."""
        async with api(ctx) as client:
            versions = await client.call("GET", f"/agents/{agent}/prompt-versions")
        in_use = next((v for v in versions if v["status"] == "approved"), None)
        return {
            "agent": agent,
            "in_use": _version(in_use, body=True) if in_use else None,
            "versions": [_version(v) for v in versions],
        }

    @server.tool()
    async def propose_prompt_version(
        ctx: Context,
        agent: Agent,
        body: Annotated[str, Field(min_length=1, max_length=50_000)],
        note: Annotated[str, Field(max_length=200, description="What changes and why")] = "",
    ) -> dict[str, Any]:
        """Propose a new version of an agent's prompt. It waits in To approve until a person
        approves it; until then the agent keeps the version in use."""
        async with api(ctx) as client:
            v = await client.call(
                "POST", f"/agents/{agent}/prompt-versions", json={"body": body, "note": note}
            )
        return _version(v)

    @server.tool()
    async def approve_prompt_version(
        ctx: Context, agent: Agent, number: Number, approve: bool = True
    ) -> dict[str, Any]:
        """Approve (the agent uses it from now on) or reject a proposed prompt version. Only a
        person who is an instance admin decides."""
        step = "approve" if approve else "reject"
        async with api(ctx) as client:
            v = await client.call("POST", f"/agents/{agent}/prompt-versions/{number}/{step}")
        return _version(v)

    @server.tool()
    async def list_agent_tasks(ctx: Context, agent: Agent) -> list[dict[str, Any]]:
        """An agent's standing tasks: when (trigger) and what (action). Run the enabled ones
        when their trigger happens."""
        async with api(ctx) as client:
            tasks = await client.call("GET", f"/agents/{agent}/tasks")
        return [
            {"id": t["id"], "trigger": t["trigger"], "action": t["action"], "enabled": t["enabled"]}
            for t in tasks
        ]
