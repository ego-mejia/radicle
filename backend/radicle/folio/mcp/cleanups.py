"""Tidying a space over MCP (RAD-195, ADR 0077): what stands out in its pages, and a plan that
waits for a person."""

from typing import Annotated, Any, Literal

from mcp.server.mcpserver import Context, MCPServer
from pydantic import BaseModel, Field

from radicle.folio.mcp.write import _explained
from radicle.platform.mcp.api import APIError, api


class CleanupChange(BaseModel):
    action: Literal["trash", "archive", "merge", "move", "rename"]
    page: Annotated[str, Field(description="Page id")]
    reason: Annotated[str, Field(description="Why, in one short sentence a person can check")]
    into: Annotated[str | None, Field(description="merge: id of the page that stays")] = None
    content_md: Annotated[
        str | None,
        Field(description="merge: all that page will say, in Markdown; leave out to keep it"),
    ] = None
    parent: Annotated[
        str | None, Field(description="move: id of its new parent; leave out for the root")
    ] = None
    space: Annotated[str | None, Field(description="move: key of another space")] = None
    title: Annotated[str | None, Field(description="rename: the new title")] = None


def _line(p: dict[str, Any]) -> dict[str, Any]:
    """One page, without the fields that say nothing."""
    line = {
        "id": p["id"],
        "title": "/".join([*p["path"], p["title"]]),
        "kind": p["kind"],
        "status": p["status"],
        "words": p["words"],
        "updated": p["updated_at"][:10],
        "author": p["author"],
        "reads": p["reads"],
        "pages_inside": p["inside"],
        "signals": p["signals"],
        "like": [{"id": a["id"], "title": a["title"], "same_text": a["score"]} for a in p["alike"]],
        "person_said_no_to": p["said_no"],
    }
    return {k: v for k, v in line.items() if v not in (None, [], 0) or k == "words"}


def register(server: MCPServer) -> None:
    @server.tool()
    async def scan_space(
        ctx: Context, space: Annotated[str, Field(description="Space key")]
    ) -> dict[str, Any]:
        """What stands out in a space's pages before tidying it: `empty`, `untitled`,
        `forgotten_draft` (never published, 60 days still), `unread` (nobody in 60 days),
        `outdated` and `alike` (says or is called the same as another). They are facts, not
        verdicts: read a page with get_page before proposing to remove it. `rest` are the
        others, by title. Read-only."""
        async with api(ctx) as client:
            found = await client.call("GET", f"/folio/spaces/{space}/cleanup-scan")
        return {
            "space": found["space"],
            "pages": found["pages"],
            "stand_out": [_line(p) for p in found["items"] if p["signals"]],
            "rest": [
                f"{p['id']} {'/'.join([*p['path'], p['title']])}"
                for p in found["items"]
                if not p["signals"]
            ],
        }

    @server.tool()
    async def propose_cleanup(
        ctx: Context,
        space: Annotated[str, Field(description="Space key")],
        changes: Annotated[list[CleanupChange], Field(description="1 to 100, one per page")],
        summary: Annotated[str, Field(description="What the plan does, in a sentence")] = "",
    ) -> dict[str, Any]:
        """Send a plan to tidy a space to To approve. Nothing changes until a person picks
        which changes to make; Radicle makes them and all can be undone. `trash` is never
        for good. Merging writes `content_md` in the page that stays and sends the other to
        the trash. Call scan_space first, and send one plan: a new one replaces the last."""
        body = {"summary": summary, "changes": [c.model_dump() for c in changes]}
        async with api(ctx) as client:
            try:
                plan = await client.call("POST", f"/folio/spaces/{space}/cleanups", json=body)
            except APIError as exc:
                raise _explained(exc) from exc
        return {"id": plan["id"], "changes": len(plan["changes"]), "waits_in": "/approvals"}
