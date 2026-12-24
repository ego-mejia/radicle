"""The catalog of UI elements over MCP (RAD-193, ADR 0068): an agent reads how the team's
buttons, cards and forms look before it writes a screen, and can propose one."""

from typing import Annotated, Any, Literal

from mcp.server.mcpserver import Context, MCPServer
from mcp.server.mcpserver.exceptions import ToolError
from pydantic import Field

from radicle.folio.mcp.write import _explained
from radicle.platform.mcp.api import APIError, api

Category = Literal["actions", "containers", "forms", "data", "messages", "navigation", "tokens"]
Space = Annotated[str | None, Field(description="Space key; every space you can read if not")]
Lines = list[str] | None
READS = ("category", "description", "states", "code", "variants", "use", "avoid", "tokens")


def _short(e: dict[str, Any]) -> dict[str, Any]:
    return {
        "name": e["node"]["title"],
        "id": e["node"]["id"],
        "space": e["space"],
        "category": e["category"],
        "description": e["description"],
        "use": e["use"],
        "states": e["states"],
    }


def register(server: MCPServer) -> None:
    @server.tool()
    async def get_ui_catalog(
        ctx: Context,
        space: Space = None,
        category: Category | None = None,
        q: Annotated[str | None, Field(description="In names, uses or tokens")] = None,
    ) -> dict[str, Any]:
        """The team's UI elements: buttons, cards, forms, colors and more, with when to use
        each. Read it before writing a screen, then get_ui_element for the code of the ones
        you need, instead of making new ones."""
        params = {"space": space, "category": category, "q": q}
        async with api(ctx) as client:
            found = await client.call(
                "GET", "/folio/ui-elements", params={k: v for k, v in params.items() if v}
            )
        out: dict[str, Any] = {"elements": [_short(e) for e in found["items"]]}
        if not found["total"]:
            out["note"] = "No elements here. A person can start a catalog in a space's UI section."
        return out

    @server.tool()
    async def get_ui_element(
        ctx: Context,
        name: Annotated[str, Field(description="Its name, e.g. button, or its page id")],
        space: Space = None,
        preview: Annotated[bool, Field(description="Also the HTML of its preview")] = False,
    ) -> dict[str, Any]:
        """One UI element to use in a screen: the code to copy, its variants and states, when
        to use it and when not, and its tokens with their light and dark values."""
        async with api(ctx) as client:
            e = await client.call(
                "GET", f"/folio/ui-elements/{name}", params={"space": space} if space else {}
            )
        out = {"name": e["node"]["title"], "id": e["node"]["id"], "space": e["space"]}
        out |= {k: e[k] for k in READS if e[k]}
        if preview and e["preview"]:
            out["preview"] = e["preview"]["code"]
        return out

    @server.tool()
    async def save_ui_element(
        ctx: Context,
        id: Annotated[str | None, Field(description="Page id, to change one")] = None,
        space: Annotated[str | None, Field(description="Or a space key, to add one")] = None,
        title: Annotated[str | None, Field(description="Its name, e.g. Button")] = None,
        description: Annotated[
            str | None, Field(description="What it is for, 40 to 400 characters")
        ] = None,
        category: Category | None = None,
        language: Literal["es", "en"] | None = None,
        owner: Annotated[str | None, Field(description="Handle of a person, not yours")] = None,
        preview: Annotated[
            str | None,
            Field(
                description="HTML or SVG for the sandbox (folio://guide/visuals). A CSS rule "
                'with [data-state="hover"] adds that state'
            ),
        ] = None,
        code: Annotated[str | None, Field(description="What people copy in your project")] = None,
        code_language: Annotated[str | None, Field(description="e.g. tsx")] = None,
        variants: Annotated[Lines, Field(description='e.g. "Primary: one per screen"')] = None,
        use: Annotated[Lines, Field(description="When to use it")] = None,
        avoid: Annotated[Lines, Field(description="When not to")] = None,
        tokens: Annotated[
            list[dict[str, str]] | None, Field(description="{name, light, dark} of each")
        ] = None,
    ) -> dict[str, Any]:
        """Write a UI element as a draft: a new one in a space, or some sections of one that
        exists, leaving the others. `missing` says what it still needs; then send it with
        submit_for_publication, and a person approves it."""
        if (id is None) == (space is None):
            raise ToolError("Send id (an element's page) or space (to add one), one of them.")
        sent = {
            "title": title,
            "description": description,
            "category": category,
            "language": language,
            "owner": owner,
            "preview": preview,
            "code": code,
            "code_language": code_language,
            "variants": variants,
            "use": use,
            "avoid": avoid,
            "tokens": tokens,
        }
        body = {k: v for k, v in sent.items() if v is not None}
        where = ("PATCH", f"/folio/nodes/{id}/ui-element")
        if space:
            where = ("POST", f"/folio/spaces/{space}/ui-elements")
        async with api(ctx) as client:
            try:
                saved = await client.call(*where, json=body)
            except APIError as exc:
                raise _explained(exc) from exc
        return {"id": saved["node"]["id"], "missing": saved["missing"]}
