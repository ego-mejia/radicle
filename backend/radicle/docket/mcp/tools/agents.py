"""Agent tools: what waits for approval, an agent's prompt and its versions, its profile and
its standing tasks."""

from typing import Annotated, Any, Literal

from mcp.server.mcpserver import Context, MCPServer
from pydantic import BaseModel, Field

from radicle.docket.mcp.tools.common import APIErrorMessage
from radicle.platform.mcp.api import api

Agent = Annotated[str, Field(description="Agent handle, e.g. bolt")]
Number = Annotated[int, Field(ge=1, description="Version number, e.g. 3")]
Sprout = Literal["leaves", "bolt", "pixels", "magnifier", "feather", "fan"]


class EvalResult(BaseModel):
    case_id: str
    passed: bool
    output: str = ""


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
        """What waits for a decision, newest first: proposed prompt versions, skill versions
        in review, new estimates (decide_estimate), and flow stages waiting for you (a review
        with review_step, or a person's approval or answer). Docs pages sent for approval are on
        Folio's server."""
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
            for e in await client.call("GET", "/estimate-proposals"):
                items.append(
                    {
                        "kind": "estimate",
                        "ticket": e["ticket"],
                        "from_hours": e["from_hours"],
                        "to_hours": e["to_hours"],
                        "agent_minutes": e["agent_minutes"],
                        "agent_minutes_max": e["agent_minutes_max"],
                        "note": e["reason"],
                        "by": e["proposed_by"],
                        "at": e["created_at"],
                    }
                )
            for w in await client.call("GET", "/flow-approvals"):
                step = w["step"]
                items.append(
                    {
                        "kind": "flow_step",
                        "ticket": w["ticket"],
                        "flow": w["flow"],
                        "stage": step["stage_name"],
                        "waits_for": step["status"],  # review, approval or asking
                        "question": w["question"],
                        "note": step["summary"],
                        "by": step["assignee"],
                        "at": step["finished_at"] or step["started_at"],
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
    async def add_eval_case(
        ctx: Context,
        agent: Agent,
        name: Annotated[str, Field(max_length=120)],
        input: Annotated[str, Field(description="What the agent is asked, e.g. a ticket")],
        expected: Annotated[str, Field(description="What a good answer does")] = "",
    ) -> dict[str, Any]:
        """Add a case to an agent's eval set. run_prompt_eval runs the set against a version."""
        body = {"name": name, "input": input, "expected": expected}
        async with api(ctx) as client:
            case = await client.call("POST", f"/agents/{agent}/eval-cases", json=body)
        return {"id": case["id"], "name": case["name"]}

    @server.tool()
    async def run_prompt_eval(
        ctx: Context,
        agent: Agent,
        number: Number,
        results: Annotated[
            list[EvalResult] | None,
            Field(description="One per case: case_id, passed and the agent's output"),
        ] = None,
    ) -> dict[str, Any]:
        """Without results: the version's prompt and the eval cases, to run here, answering each
        case as the agent would with that prompt. Then call again with the results: the Prompts
        lab compares versions by them."""
        async with api(ctx) as client:
            if results is None:
                versions = await client.call("GET", f"/agents/{agent}/prompt-versions")
                version = next((v for v in versions if v["number"] == number), None)
                if version is None:
                    raise APIErrorMessage(f"@{agent}'s prompt has no v{number}. See get_prompt.")
                cases = await client.call("GET", f"/agents/{agent}/eval-cases")
                return {
                    "prompt": version["body"],
                    "cases": [
                        {k: c[k] for k in ("id", "name", "input", "expected")} for c in cases
                    ],
                    "next": "Answer each case with this prompt, judge it, then send results.",
                }
            score = await client.call(
                "POST",
                f"/agents/{agent}/prompt-versions/{number}/eval-results",
                json={"results": [r.model_dump() for r in results]},
            )
        return dict(score)

    @server.tool()
    async def update_agent_profile(
        ctx: Context,
        agent: Agent,
        department: Annotated[str | None, Field(max_length=60)] = None,
        role: Annotated[str | None, Field(max_length=80)] = None,
        color: Annotated[str | None, Field(description="Hex like #F0A33A")] = None,
        sprout: Annotated[
            Sprout | None, Field(description="The sprout on its figure; its role suggests one")
        ] = None,
    ) -> dict[str, Any]:
        """Change how an agent shows on the Agents screen: department, role, color or sprout.
        What you leave out stays as it is. Only an instance admin can change it."""
        fields = {"department": department, "role": role, "color": color, "sprout": sprout}
        body = {k: v for k, v in fields.items() if v is not None}
        if not body:
            raise APIErrorMessage("Send at least one of department, role, color or sprout.")
        async with api(ctx) as client:
            a = await client.call("PATCH", f"/agents/{agent}", json=body)
        return {k: a[k] for k in ("handle", "department", "role", "color", "sprout")}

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

    @server.tool()
    async def get_agent_history(ctx: Context, agent: Agent) -> list[dict[str, Any]]:
        """What changed in an agent and who did it, newest first: the skills it got or lost, its
        prompt versions, permissions, look and tasks."""
        async with api(ctx) as client:
            changes = await client.call("GET", f"/agents/{agent}/history")
        return [{k: v for k, v in c.items() if k != "id" and v} for c in changes]

    @server.tool()
    async def export_agent(ctx: Context, agent: Agent) -> dict[str, Any]:
        """An agent as an ICM folder: AGENTS.md, CONTEXT.md, its approved prompt and every
        version, its approved skills, permissions, tasks, eval set and agent.json. Write the
        files under `root/` and work as the agent from there; Radicle never runs it."""
        async with api(ctx) as client:
            folder = await client.call("GET", f"/agents/{agent}/folder")
        return {
            "root": folder["root"],
            "files": folder["files"],
            "next": f"Write each file under {folder['root']}/ and read AGENTS.md first.",
        }
