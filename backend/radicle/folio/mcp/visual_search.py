"""Finding visuals over MCP (RAD-204, ADR 0076): the ones most like a question as cards in
the chat, the source of one, and keeping a new one. They are also on /mcp, where most chats
connect."""

from typing import Annotated, Any, Literal

from mcp.server.mcpserver import Context, MCPServer
from pydantic import Field

from radicle.folio.mcp.write import _explained
from radicle.platform.config import get_settings
from radicle.platform.mcp.api import APIError, api
from radicle.platform.mcp.views import UI

Kind = Literal["diagram", "image", "chart", "interactive"]
VisualId = Annotated[str, Field(description="Its id, from search_visuals")]
PICK = (
    "The person sees these as cards and may pick one; you get its id in their next message. "
    "In a chat that doesn't draw, list them by title and ask whether it is one of them."
)
NONE = (
    "There is nothing like that in the pages this person can see. Ask in other words, or draw "
    "it and keep it with save_visual."
)


def _link(url: str) -> str:
    return get_settings().base_url.rstrip("/") + url


def _card(v: dict[str, Any]) -> dict[str, Any]:
    kept = {k: v[k] for k in ("id", "title", "description", "kind", "tags", "page", "similarity")}
    return {k: found for k, found in kept.items() if found not in (None, "", [])} | {
        "url": _link(v["url"])
    }


def register(server: MCPServer) -> None:
    @server.tool(meta=UI)
    async def search_visuals(
        ctx: Context,
        q: Annotated[str, Field(description="What it shows, in the person's words")],
        k: Annotated[int, Field(ge=1, le=12, description="How many")] = 4,
        kind: Kind | None = None,
        project: Annotated[str | None, Field(description="Project key, e.g. PA")] = None,
        space: Annotated[str | None, Field(description="Docs space key")] = None,
        tag: str | None = None,
    ) -> dict[str, Any]:
        """The diagrams, images, charts and SVGs of Docs most like a question, by meaning and
        by words. Use it when someone asks whether there is a diagram or an image of
        something, and before you draw a new one. Chats that draw MCP Apps show them as cards
        and tell you which one the person picks."""
        params = {"q": q, "limit": k, "kind": kind, "project": project, "space": space, "tag": tag}
        async with api(ctx) as client:
            found = await client.call("GET", "/folio/visuals", params=params)
        cards = [_card(v) for v in found["items"]]
        if not cards:
            return {"blocks": [{"type": "note", "text": NONE}], "note": NONE}
        return {"blocks": [{"type": "visuals", "items": cards}], "note": PICK}

    @server.tool()
    async def get_visual(
        ctx: Context,
        id: VisualId,
        thumbnail: Annotated[bool, Field(description="Only for the chat's cards")] = False,
    ) -> dict[str, Any]:
        """One visual with its source: the SVG or HTML, the Mermaid, the chart's data or the
        image's asset, to explain it, change it or put it in another page."""
        async with api(ctx) as client:
            v = await client.call("GET", f"/folio/visuals/{id}", params={"thumbnail": thumbnail})
        extra = {k: v[k] for k in ("project", "space", "page_id", "author", "published_at") if v[k]}
        if v["thumbnail"]:
            extra["thumbnail"] = v["thumbnail"]
        return _card(v) | extra | {"block": v["block"]}

    @server.tool()
    async def save_visual(
        ctx: Context,
        space: Annotated[str, Field(description="Docs space key")],
        title: Annotated[str, Field(description="A few words")],
        description: Annotated[
            str, Field(description="What it shows and what for, 40 to 400 characters")
        ],
        code: Annotated[
            str,
            Field(
                description="SVG or HTML (folio://guide/visuals), or a ```mermaid or "
                "```chart{kind=bar} block"
            ),
        ],
        tags: Annotated[list[str], Field(min_length=1, max_length=10)],
        kind: Kind | None = None,
        project: Annotated[str | None, Field(description="Project key, e.g. PA")] = None,
        language: Annotated[str | None, Field(description="Of its text: es or en")] = None,
        owner: Annotated[str | None, Field(description="Handle of a person, not yours")] = None,
    ) -> dict[str, Any]:
        """Keep a visual on its own page of Docs, so people and agents find it later. The date
        and the author are filled in. What an agent sends waits for a person's approval. To
        put one inside a page use insert_visual, insert_diagram or insert_chart."""
        data = {
            "title": title,
            "description": description,
            "code": code,
            "tags": ", ".join(tags),
            "kind": kind,
            "project": project,
            "language": language,
            "owner": owner,
        }
        async with api(ctx) as client:
            try:
                saved = await client.call("POST", f"/folio/spaces/{space}/visuals", data=data)
            except APIError as exc:
                raise _explained(exc) from exc
        node = saved["node"]
        return {
            "page_id": node["id"],
            "url": _link(f"/folio/p/{node['id']}-{node['slug']}"),
            "status": "published" if saved["published"] else "waiting for approval",
        }
