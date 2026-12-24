"""Custom views over MCP (RAD-178, ADR 0075): put one together with the blocks of the UI kit,
see it drawn in the chat, save it in Radicle, open it again and share it."""

from typing import Annotated, Any, Literal

from mcp.server.mcpserver import Context, MCPServer
from pydantic import Field

from radicle.docket.mcp.tools.common import APIErrorMessage
from radicle.docket.mcp.tools.views import UI
from radicle.platform.mcp.api import RadicleAPI, api

Blocks = Annotated[
    list[dict[str, Any]],
    Field(
        description='In order, up to 20, each like {"type": "tiles", "metrics": ["closed", '
        '"late"]}. Say what to ask for, never the numbers: '
        "tiles{metrics,compare} · bars{metric,split,goal} · line{metric,x,last,goal} · "
        "barlist{by,metric,limit} · table{rows,columns,sort} · list{query,limit} · "
        "waves{project,milestone,show} · note{text,tone} · tabs{tabs:[{label,blocks}]}; and "
        "timeline, stepper, tree, diff and pipeline with your text, as in list_view_blocks. "
        "metrics: closed, created, open, late, on_time, hours. by, rows: assignee, area, "
        "project, milestone, type, priority, tag. split: kind (people and agents), area, "
        "project, type, priority. Any of them takes title, query (RQL) and only (week or month)"
    ),
]
Range = Annotated[
    Literal["week", "month"] | None,
    Field(description="week is the last 7 days, month the last 4 weeks"),
]
Scope = Annotated[
    str | None, Field(description="RQL for the whole view, e.g. project = RAD; default: all")
]
Lang = Annotated[Literal["en", "es"], Field(description="Language of its titles and dates")]
View = Annotated[str, Field(description="Title or id of a saved view, from list_views")]


def _summary(v: dict[str, Any]) -> dict[str, Any]:
    kept = {k: v[k] for k in ("id", "title", "description", "range", "block_types", "mine")}
    shared = [f"@{s['name']}" if s["kind"] == "user" else s["name"] for s in v["shared_with"]]
    return kept | {"owner": v["owner"]["handle"], "shared_with": shared}


def _shown(v: dict[str, Any]) -> dict[str, Any]:
    kept = {k: v[k] for k in ("title", "subtitle", "range", "query", "spec", "blocks")}
    return kept | ({"id": v["view"]["id"], "mine": v["view"]["mine"]} if "view" in v else {})


async def _find(client: RadicleAPI, view: str) -> str:
    """The id of a saved view by title or id."""
    items = (await client.call("GET", "/views"))["items"]
    wanted = view.strip().casefold()
    found = [v for v in items if wanted in (v["id"], v["title"].casefold())]
    if len(found) > 1:
        found = [v for v in found if v["mine"]] if sum(v["mine"] for v in found) == 1 else found
    if len(found) == 1:
        return str(found[0]["id"])
    if found:
        ids = ", ".join(f"{v['id']} (by {v['owner']['handle']})" for v in found)
        raise APIErrorMessage(f"Several views are called {view!r}. Use the id: {ids}.")
    names = ", ".join(v["title"] for v in items) or "none yet"
    raise APIErrorMessage(f"No saved view is called {view!r}. You can open: {names}.")


def register(server: MCPServer) -> None:
    @server.tool(meta=UI)
    async def compose_view(
        ctx: Context,
        title: str,
        blocks: Blocks,
        range: Range = "week",
        query: Scope = None,
        lang: Lang = "en",
    ) -> dict[str, Any]:
        """Put together a view nobody made yet, like a weekly progress, from the UI kit's
        blocks. Radicle works out the figures with this person's permissions, and chats that
        draw MCP Apps show it with week and month, its blocks and a button to save it. It
        isn't saved until they ask for it."""
        body = {"title": title, "blocks": blocks, "range": range or "week", "query": query}
        async with api(ctx) as client:
            return _shown(
                await client.call("POST", "/views/compose", params={"lang": lang}, json=body)
            )

    @server.tool()
    async def save_view(
        ctx: Context,
        title: str,
        blocks: Blocks,
        range: Range = "week",
        query: Scope = None,
        description: Annotated[str, Field(description="What it is for, in a line")] = "",
    ) -> dict[str, Any]:
        """Save a view in Radicle, under Views, to open it any day with fresh data. Ask the
        person first, with its title and blocks. Only they see it until it is shared."""
        body = {
            "title": title,
            "blocks": blocks,
            "range": range or "week",
            "query": query,
            "description": description,
        }
        async with api(ctx) as client:
            return _summary((await client.call("POST", "/views", json=body))["view"])

    @server.tool()
    async def update_view(
        ctx: Context,
        view: View,
        title: str | None = None,
        blocks: Annotated[
            list[dict[str, Any]] | None,
            Field(description="Every block it will have, as in compose_view; read `spec` first"),
        ] = None,
        range: Range = None,
        query: Annotated[
            str | None, Field(description='RQL for the whole view; "" for every ticket')
        ] = None,
        description: str | None = None,
    ) -> dict[str, Any]:
        """Change a view this person saved. What you leave out stays as it was. Whoever it is
        shared with sees the change, so ask before you do it."""
        given = {"title": title, "blocks": blocks, "range": range, "description": description}
        body: dict[str, Any] = {k: v for k, v in given.items() if v is not None}
        if query is not None:
            body["query"] = query or None
        async with api(ctx) as client:
            found = await _find(client, view)
            return _summary((await client.call("PATCH", f"/views/{found}", json=body))["view"])

    @server.tool(meta=UI)
    async def show_view(
        ctx: Context, view: View, range: Range = None, lang: Lang = "en"
    ) -> dict[str, Any]:
        """Open a saved view with today's data, e.g. when someone says: show me my progress.
        Chats that draw MCP Apps show it inline; otherwise tell it in a few lines."""
        params = {"lang": lang} | ({"range": range} if range else {})
        async with api(ctx) as client:
            found = await _find(client, view)
            return _shown(await client.call("GET", f"/views/{found}", params=params))

    @server.tool()
    async def list_views(ctx: Context) -> list[dict[str, Any]]:
        """The custom views this person saved and the ones shared with them."""
        async with api(ctx) as client:
            return [_summary(v) for v in (await client.call("GET", "/views"))["items"]]

    @server.tool()
    async def share_view(
        ctx: Context,
        view: View,
        people: Annotated[list[str] | None, Field(description="Handles")] = None,
        projects: Annotated[
            list[str] | None, Field(description="Keys: everyone in the project")
        ] = None,
    ) -> dict[str, Any]:
        """Say who may open a view this person saved. It replaces the whole list, so read
        `shared_with` first. Each one sees it with their own data. Ask before sharing."""
        body = {"people": [p.lstrip("@") for p in people or []], "projects": projects or []}
        async with api(ctx) as client:
            found = await _find(client, view)
            return _summary(await client.call("PUT", f"/views/{found}/shares", json=body))
