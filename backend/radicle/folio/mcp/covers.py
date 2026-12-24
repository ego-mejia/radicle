"""Covers over MCP (RAD-186): see what a cover can be and put one on a page or a space."""

from typing import Annotated, Any

from mcp.server.mcpserver import Context, MCPServer
from mcp.server.mcpserver.exceptions import ToolError
from pydantic import Field

from radicle.platform.mcp.api import api


def register(server: MCPServer) -> None:
    @server.tool()
    async def list_covers(
        ctx: Context,
        photos: Annotated[
            str | None, Field(description="Also search Unsplash photos, e.g. mountains")
        ] = None,
    ) -> dict[str, Any]:
        """The covers a page or a space can have: colors, gradients and gallery images, and
        Unsplash photos when an admin turned them on. Use one with set_cover."""
        async with api(ctx) as client:
            options = await client.call("GET", "/folio/covers")
            out = {
                "covers": [p["key"] for p in options["presets"]],
                "unsplash": options["unsplash"],
            }
            if photos:
                found = await client.call("GET", "/folio/covers/unsplash", params={"q": photos})
                keep = ("id", "description", "author")
                out["photos"] = [{k: p[k] for k in keep} for p in found["items"]]
        return out

    @server.tool()
    async def set_cover(
        ctx: Context,
        id: Annotated[str | None, Field(description="Page id, to change its cover")] = None,
        space: Annotated[str | None, Field(description="Or a space key (its admins)")] = None,
        cover: Annotated[
            str | None, Field(description="A key from list_covers, e.g. gradient-lime")
        ] = None,
        photo_id: Annotated[
            str | None, Field(description="Or an Unsplash photo id from list_covers")
        ] = None,
    ) -> dict[str, Any]:
        """Put a cover on a page or on a space's Start here card. Without cover or photo_id
        it removes the one it has. It shows right away, no approval needed."""
        if (id is None) == (space is None):
            raise ToolError("Send id (a page) or space, one of them.")
        path = f"/folio/nodes/{id}" if id else f"/folio/spaces/{space}"
        choice = {"preset": cover, "unsplash_id": photo_id} if cover or photo_id else None
        async with api(ctx) as client:
            saved = await client.call("PATCH", path, json={"cover": choice})
        return {"id" if id else "space": id or space, "cover": saved["cover"]}
