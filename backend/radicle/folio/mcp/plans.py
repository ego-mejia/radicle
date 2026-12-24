"""The plan of a milestone over MCP (RAD-212, ADR 0083): your Claude writes it, a person
validates it, and then it says how to carry it out."""

from typing import Annotated, Any, Literal
from urllib.parse import quote

from mcp.server.mcpserver import Context, MCPServer
from pydantic import Field

from radicle.folio.mcp.write import _explained
from radicle.platform.config import get_settings
from radicle.platform.mcp.api import APIError, api

Project = Annotated[str, Field(description="Project key, e.g. PA")]
MilestoneName = Annotated[str, Field(description="Milestone name, e.g. v0.2.0")]


def _path(project: str, milestone: str) -> str:
    return f"/folio/plans/{quote(project.strip().upper(), safe='')}/{quote(milestone, safe='')}"


def _where(project: str, milestone: str) -> str:
    base = get_settings().base_url.rstrip("/")
    return f"{base}/p/{project}/milestones/{quote(milestone, safe='')}?tab=plan"


def register(server: MCPServer) -> None:
    @server.tool()
    async def get_milestone_plan(
        ctx: Context,
        project: Project,
        milestone: MilestoneName,
        language: Literal["es", "en"] = "en",
    ) -> dict[str, Any]:
        """The plan of a milestone: what it brings, its decisions and how it is verified. With
        state validated, how_to_run says how to carry it out: follow it when the person asks
        you to run the plan. A draft is not for running yet: a person validates it first. The
        tickets of each wave are in get_milestone_waves."""
        async with api(ctx) as client:
            plan = await client.call("GET", _path(project, milestone))
            run = None
            if plan["state"] == "validated":
                url = f"{_path(project, milestone)}/prompt"
                run = (await client.call("GET", url, params={"language": language}))["prompt"]
        seen = plan["validated_version"]
        out = {
            "project": plan["project"],
            "milestone": plan["milestone"],
            "state": plan["state"],
            "open": _where(plan["project"], plan["milestone"]),
            "page_id": plan["page"]["id"] if plan["page"] else None,
            "validated": {k: seen[k] for k in ("number", "by", "at", "note")} if seen else None,
            "content_md": (plan["validated"] or plan["draft"] or {}).get("content_md"),
            # What was written after the version that counts.
            "changes_md": plan["draft"]["content_md"]
            if plan["draft"] and plan["validated"]
            else None,
            "waits_in_to_approve": plan["submission_id"] is not None,
            "how_to_run": run,
        }
        return {k: v for k, v in out.items() if v is not None}

    @server.tool()
    async def save_milestone_plan(
        ctx: Context,
        project: Project,
        milestone: MilestoneName,
        content_md: Annotated[
            str,
            Field(
                description="The whole plan in Markdown, in the person's language: what for, "
                "what it brings, decisions, how it is verified and risks. Not the list of "
                "tickets by wave: Radicle adds a live block with them, under a heading called "
                "Waves (or Olas) if you leave one"
            ),
        ],
        note: Annotated[str | None, Field(description="What changed, and why")] = None,
        title: str | None = None,
        language: Literal["es", "en"] = "en",
        space: Annotated[
            str | None, Field(description="Docs space of a new one; the project's if left out")
        ] = None,
        owner: Annotated[str | None, Field(description="Handle of a person, not yours")] = None,
    ) -> dict[str, Any]:
        """Write the plan of a milestone, or write it again over the one it has, and send it
        to To approve. It is a draft until a person validates it; the version they validated
        before still counts. Order the tickets with link_tickets and set_ticket_wave first, and
        give each its estimate. To change a plan, read it with get_milestone_plan and send it
        whole."""
        body = {
            "content_md": content_md,
            "note": note,
            "title": title,
            "language": language,
            "space": space,
            "owner": owner,
            "send": True,
        }
        async with api(ctx) as client:
            try:
                plan = await client.call("PUT", _path(project, milestone), json=body)
            except APIError as exc:
                raise _explained(exc) from exc
        return {
            "state": plan["state"],
            "page_id": plan["page"]["id"],
            "open": _where(plan["project"], plan["milestone"]),
            "next": "A person reads it there or in To approve, and validates it.",
        }
