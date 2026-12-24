"""The developer's notebook over MCP (RAD-166). The person talks to their own Claude, which
tidies what they said into entries; Radicle only keeps them and never calls a model
(ADR 0052). Every change is confirmed in the chat before the tool runs."""

import base64
import binascii
import inspect
from collections.abc import Callable
from datetime import date
from typing import Annotated, Any, Literal

from mcp.server.mcpserver import Context, MCPServer
from pydantic import BaseModel, ConfigDict, Field

from radicle.docket.mcp.tools.common import APIErrorMessage
from radicle.docket.mcp.tools.files import MCP_UPLOAD_LIMIT
from radicle.docket.mcp.tools.views import UI
from radicle.platform.mcp.api import api

Note = Annotated[str, Field(description="Entry id, from list_notes")]
CONFIRM = (
    "Show the person what will change, as it will be saved, and call it only after they "
    "say yes in the chat."
)


def confirmed[F: Callable[..., Any]](fn: F) -> F:
    """A write tool: its description ends asking the client to confirm first."""
    fn.__doc__ = f"{inspect.cleandoc(fn.__doc__ or '')} {CONFIRM}"
    return fn


class NoteIn(BaseModel):
    model_config = ConfigDict(extra="forbid")

    text: str = Field(description="One item, tidy and short, in the person's language")
    due_date: date | None = Field(default=None, description="Only if they gave or agreed one")
    links: list[str] = Field(default_factory=list, description="https:// links they sent")
    tags: list[str] = Field(default_factory=list)
    ticket: str | None = Field(default=None, description="Ticket key it is about, e.g. PA-4")
    branch: str | None = None
    source: str | None = Field(default=None, description="What they said, word for word")


class NoteChanges(BaseModel):
    """Fields to change. Omit a field to keep it; send due_date, ticket or branch null to
    clear it. A new due_date postpones the entry."""

    model_config = ConfigDict(extra="forbid")

    text: str | None = None
    due_date: date | None = None
    links: list[str] | None = None
    tags: list[str] | None = None
    ticket: str | None = None
    branch: str | None = None


def brief(e: dict[str, Any]) -> dict[str, Any]:
    ticket = e["ticket"]
    return {
        "id": e["id"],
        "text": e["text"],
        "due_date": e["due_date"],
        "links": e["links"],
        "tags": e["tags"],
        "ticket": f"{ticket['key']} · {ticket['status']}" if ticket else None,
        "branch": e["branch"],
        "started": e["started_at"] is not None,
        "closed_at": e["closed_at"],
        "images": [i["filename"] for i in e["images"]],
    }


def register(server: MCPServer) -> None:
    @server.tool()
    async def list_notes(
        ctx: Context,
        page: Literal["pending", "closed"] = "pending",
        order: Annotated[
            Literal["due", "added"], Field(description="Pending: by date or as written")
        ] = "due",
        cursor: str | None = None,
        limit: Annotated[int, Field(ge=1, le=200)] = 50,
    ) -> dict[str, Any]:
        """The person's notebook: Pending (started ones first, then by due date) or Closed
        (newest first). Each entry has its id, text, date, links, tags and linked ticket."""
        params = {"page": page, "order": order, "cursor": cursor, "limit": limit}
        async with api(ctx) as client:
            out = await client.call("GET", "/me/notebook", params=params)
        return {
            "items": [brief(e) for e in out["items"]],
            "next_cursor": out["next_cursor"],
            "counts": out["counts"],
        }

    @server.tool(meta=UI)
    async def get_notebook_summary(
        ctx: Context,
        lang: Annotated[Literal["en", "es"], Field(description="The person's language")] = "en",
    ) -> dict[str, Any]:
        """Where did I leave off: what they closed yesterday, what is due today and late,
        what matters most and the week, counted from the notebook's dates. Hosts that draw
        MCP Apps show `blocks` inline; otherwise tell it in a few lines."""
        async with api(ctx) as client:
            s = await client.call("GET", "/me/notebook/summary", params={"lang": lang})
        title = "Tu libreta" if lang == "es" else "Your notebook"
        return {
            "title": f"{title} · {s['date']}",
            "blocks": s["blocks"],
            "date": s["date"],
            "pending": s["pending"],
            "closed_yesterday": s["closed_yesterday"],
            **{k: [brief(e) for e in s[k]] for k in ("focus", "due_today", "late")},
            "left_yesterday": [brief(e) for e in s["left_yesterday"]],
        }

    @server.tool()
    @confirmed
    async def add_notes(ctx: Context, notes: list[NoteIn]) -> list[dict[str, Any]]:
        """Add 1 to 20 entries to the person's Pending page. Split what they said into
        items, give each a date only if they gave one or accepted yours, and keep their
        links."""
        body = {"entries": [n.model_dump(mode="json") for n in notes]}
        async with api(ctx) as client:
            out = await client.call("POST", "/me/notebook", json=body)
        return [brief(e) for e in out["items"]]

    @server.tool()
    @confirmed
    async def update_note(ctx: Context, note: Note, changes: NoteChanges) -> dict[str, Any]:
        """Edit an entry or postpone it with a new due_date."""
        body = changes.model_dump(mode="json", exclude_unset=True)
        if not body:
            raise APIErrorMessage("Send at least one field in `changes`.")
        async with api(ctx) as client:
            return brief(await client.call("PATCH", f"/me/notebook/{note}", json=body))

    @server.tool()
    @confirmed
    async def close_note(ctx: Context, note: Note) -> dict[str, Any]:
        """Mark an entry validated: it moves to Closed with today's date."""
        async with api(ctx) as client:
            return brief(await client.call("POST", f"/me/notebook/{note}/close"))

    @server.tool()
    @confirmed
    async def reopen_note(ctx: Context, note: Note) -> dict[str, Any]:
        """Bring a closed entry back to Pending."""
        async with api(ctx) as client:
            return brief(await client.call("POST", f"/me/notebook/{note}/reopen"))

    @server.tool()
    @confirmed
    async def start_note(
        ctx: Context,
        note: Note,
        project: Annotated[
            str | None, Field(description="Project key; creates the ticket if it has none")
        ] = None,
        type: Literal["task", "bug", "draft"] = "task",
        area: Annotated[str | None, Field(description="Required by tasks and bugs")] = None,
        branch: Annotated[str | None, Field(description="The branch they will work on")] = None,
    ) -> dict[str, Any]:
        """Start an entry: it goes on top as in progress. With `project` and no linked
        ticket, Radicle creates the ticket, assigned to the person. Radicle never creates
        the git branch; create it yourself if they ask. Say which ticket it will create
        and where."""
        body = {"project": project, "type": type, "area": area, "branch": branch}
        async with api(ctx) as client:
            return brief(await client.call("POST", f"/me/notebook/{note}/start", json=body))

    @server.tool()
    @confirmed
    async def delete_note(ctx: Context, note: Note) -> dict[str, Any]:
        """Delete an entry and its images for good. To finish one, use close_note
        instead."""
        async with api(ctx) as client:
            await client.call("DELETE", f"/me/notebook/{note}")
        return {"deleted": note}

    @server.tool()
    @confirmed
    async def attach_note_image(
        ctx: Context,
        note: Note,
        filename: str,
        content_base64: Annotated[str, Field(description="PNG, JPEG, WebP or GIF in base64")],
    ) -> dict[str, Any]:
        """Add a screenshot or photo the person sent to an entry, up to 10 MB."""
        try:
            content = base64.b64decode(content_base64, validate=True)
        except (binascii.Error, ValueError):
            raise APIErrorMessage("content_base64 is not valid base64.") from None
        if len(content) > MCP_UPLOAD_LIMIT:
            raise APIErrorMessage("Through MCP an image takes at most 10 MB.")
        async with api(ctx) as client:
            out = await client.call(
                "POST", f"/me/notebook/{note}/images", files={"file": (filename, content)}
            )
        return brief(out)
