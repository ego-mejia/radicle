"""Tours over MCP (RAD-211, ADR 0082): someone asks their Claude how something is done, and it
leaves a walkthrough in Help that Radi plays on the real screen."""

from typing import Annotated, Any

from mcp.server.mcpserver import Context, MCPServer
from pydantic import Field

from radicle.docket.mcp.tools.common import APIErrorMessage
from radicle.platform.config import get_settings
from radicle.platform.mcp.api import RadicleAPI, api

Steps = Annotated[
    list[dict[str, Any]],
    Field(
        description='In order, up to 12, each like {"target": "nav.approvals", "action": '
        '"click", "text": "Here is what waits for you."}. target: from list_tour_targets. '
        "action: point, or click to open a page, a tab or a dialog. text: what Radi says "
        "there, in the person's language, one or two short sentences"
    ),
]
Tour = Annotated[str, Field(description="Title or id of a tour, from list_tours")]


def _summary(t: dict[str, Any]) -> dict[str, Any]:
    kept = {k: t[k] for k in ("id", "title", "description", "shared", "mine")}
    steps = [{k: s[k] for k in ("target", "action", "text")} for s in t["steps"]]
    url = f"{get_settings().base_url.rstrip('/')}/help?tour={t['id']}"
    return kept | {"by": t["owner"]["handle"], "steps": steps, "play": url}


async def _find(client: RadicleAPI, tour: str) -> str:
    """The id of a tour by title or id."""
    items = (await client.call("GET", "/assistant/tours"))["items"]
    wanted = tour.strip().casefold()
    found = [t for t in items if wanted in (t["id"], t["title"].casefold())]
    if len(found) == 1:
        return str(found[0]["id"])
    if found:
        ids = ", ".join(f"{t['id']} (by {t['owner']['handle']})" for t in found)
        raise APIErrorMessage(f"Several tours are called {tour!r}. Use the id: {ids}.")
    names = ", ".join(t["title"] for t in items) or "none yet"
    raise APIErrorMessage(f"No tour is called {tour!r}. There are: {names}.")


def register(server: MCPServer) -> None:
    @server.tool()
    async def list_tour_targets(
        ctx: Context,
        about: Annotated[
            str | None, Field(description="Only the ones with this word, e.g. approve or planning")
        ] = None,
    ) -> list[dict[str, Any]]:
        """The parts of Radicle's screen a tour can point at, with what each one is. Read it
        before create_tour: nothing outside this list works."""
        async with api(ctx) as client:
            items = (await client.call("GET", "/assistant/tour-targets"))["items"]
        word = (about or "").strip().casefold()
        found = [t for t in items if word in f"{t['target']} {t['about']}".casefold()]
        # What is always the case isn't worth its words.
        return [
            {"target": t["target"], "about": t["about"]}
            | ({"page": t["page"]} if t["page"] else {})
            | ({} if t["can_click"] else {"only": "point"})
            | ({"after_clicking": t["after"]} if t["after"] else {})
            for t in found or items
        ]

    @server.tool()
    async def create_tour(
        ctx: Context,
        title: Annotated[str, Field(description="What it teaches: Approve a cleanup plan")],
        steps: Steps,
        description: Annotated[str, Field(description="In a line, for its card in Help")] = "",
        shared: Annotated[
            bool | None,
            Field(
                description="Everyone sees it in Help. By default only this person does; if you "
                "have an account of your own, everyone does, so they can find it"
            ),
        ] = None,
    ) -> dict[str, Any]:
        """Teach how something is done in Radicle with a walkthrough: Radi moves the cursor to
        each part of the real screen and explains it. It stays in Help. Read list_tour_targets
        first. Give the person the `play` link: it starts there."""
        body = {"title": title, "steps": steps, "description": description, "shared": shared}
        async with api(ctx) as client:
            return _summary(await client.call("POST", "/assistant/tours", json=body))

    @server.tool()
    async def list_tours(ctx: Context) -> list[dict[str, Any]]:
        """The walkthroughs people and agents made for Help, with their steps and the link that
        plays each one."""
        async with api(ctx) as client:
            items = (await client.call("GET", "/assistant/tours"))["items"]
        return [_summary(t) for t in items]

    @server.tool()
    async def update_tour(
        ctx: Context,
        tour: Tour,
        title: str | None = None,
        steps: Annotated[
            list[dict[str, Any]] | None,
            Field(description="Every step it will have, as in create_tour"),
        ] = None,
        description: str | None = None,
        shared: Annotated[
            bool | None, Field(description="true: everyone sees it in Help. false: its owner")
        ] = None,
    ) -> dict[str, Any]:
        """Change a tour, or share it. What you leave out stays as it was."""
        given = {"title": title, "steps": steps, "description": description, "shared": shared}
        body = {k: v for k, v in given.items() if v is not None}
        async with api(ctx) as client:
            found = await _find(client, tour)
            return _summary(await client.call("PATCH", f"/assistant/tours/{found}", json=body))

    @server.tool()
    async def delete_tour(ctx: Context, tour: Tour) -> dict[str, Any]:
        """Delete a tour, for everyone. It can't be undone, so ask the person first."""
        async with api(ctx) as client:
            found = await _find(client, tour)
            await client.call("DELETE", f"/assistant/tours/{found}")
        return {"deleted": tour}
