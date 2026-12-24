"""Planning's projects table over MCP (RAD-188): read it, save it and share it. The public link
is made only in the app, by a person (ADR 0064)."""

from datetime import date
from typing import Annotated, Any

from mcp.server.mcpserver import Context, MCPServer
from pydantic import BaseModel, ConfigDict, Field

from radicle.docket.api.schemas.planning_table import Column, State
from radicle.docket.mcp.tools.common import APIErrorMessage
from radicle.platform.mcp.api import RadicleAPI, api

View = Annotated[str, Field(description="Name or id of a saved view, from list_planning_views")]


class TableRow(BaseModel):
    """What you type for a project, over its calculated dates. Leave a field out to keep it;
    null goes back to the calculated date, or to no lead."""

    model_config = ConfigDict(extra="forbid")

    start: date | None = None
    end: date | None = None
    lead: str | None = Field(default=None, description="Handle of who leads it")


class ShareWith(BaseModel):
    model_config = ConfigDict(extra="forbid")

    name: str = Field(description="A handle, or a group's name")
    can_edit: bool = False


def _summary(view: dict[str, Any]) -> dict[str, Any]:
    return {
        "id": view["id"],
        "name": view["name"],
        "owner": view["owner"]["handle"],
        "can_edit": view["can_edit"],
        "shared_with": [
            {k: s[k] for k in ("kind", "name", "can_edit")} for s in view["shared_with"]
        ],
    }


def _rows(rows: list[dict[str, Any]]) -> list[dict[str, Any]]:
    return [r | {"lead": r["lead"]["handle"] if r["lead"] else None} for r in rows]


def _table(view: dict[str, Any]) -> dict[str, Any]:
    kept = {k: view[k] for k in ("projects", "columns", "states")}
    return _summary(view) | kept | {"rows": _rows(view["rows"])}


async def _find(client: RadicleAPI, view: str) -> str:
    """The id of a saved view by name or id."""
    items = (await client.call("GET", "/planning/views"))["items"]
    wanted = view.strip().casefold()
    found = [v for v in items if wanted in (v["id"], v["name"].casefold())]
    if len(found) == 1:
        return str(found[0]["id"])
    if found:
        ids = ", ".join(f"{v['id']} (by {v['owner']['handle']})" for v in found)
        raise APIErrorMessage(f"Several views are called {view!r}. Use the id: {ids}.")
    names = ", ".join(v["name"] for v in items) or "none yet"
    raise APIErrorMessage(f"No saved view is called {view!r}. You can open: {names}.")


def register(server: MCPServer) -> None:
    @server.tool()
    async def list_planning_views(ctx: Context) -> list[dict[str, Any]]:
        """Saved tables of projects: the ones you made and the ones shared with you."""
        async with api(ctx) as client:
            found = await client.call("GET", "/planning/views")
        return [_summary(v) for v in found["items"]]

    @server.tool()
    async def get_planning_table(
        ctx: Context,
        view: Annotated[
            str | None, Field(description="Name or id of a saved view; leave it out for all")
        ] = None,
        projects: Annotated[
            list[str] | None,
            Field(description='Without a view: project keys, e.g. ["RAD", "VG"]; default all'),
        ] = None,
    ) -> dict[str, Any]:
        """One row per project: lead, start, end, % done, state and next milestone, like the
        Projects tab in Planning. Only projects you can see show, in a shared view too."""
        async with api(ctx) as client:
            if view:
                found = await _find(client, view)
                return _table(await client.call("GET", f"/planning/views/{found}"))
            params = {"projects": ",".join(projects)} if projects else None
            table = await client.call("GET", "/planning/table", params=params)
        return {"rows": _rows(table["rows"])}

    @server.tool()
    async def save_planning_view(
        ctx: Context,
        name: Annotated[str, Field(description="Its name; with `view`, the new one")],
        view: Annotated[
            str | None, Field(description="Name or id of the view to change; without it, a new one")
        ] = None,
        projects: Annotated[
            list[str] | None, Field(description="Project keys in order; default: all yours today")
        ] = None,
        columns: Annotated[list[Column] | None, Field(description="Default: all")] = None,
        states: Annotated[
            list[State] | None, Field(description="Only rows in these states; [] for all")
        ] = None,
        rows: Annotated[
            dict[str, TableRow] | None,
            Field(description="Dates and lead by project key; the other projects stay"),
        ] = None,
    ) -> dict[str, Any]:
        """Save the projects table with a name, or change a saved one. What you leave out
        stays as it was. Dates come from the open milestones until someone types them."""
        body: dict[str, Any] = {"name": name}
        given = {"projects": projects, "columns": columns, "states": states}
        body |= {k: v for k, v in given.items() if v is not None}
        if rows is not None:
            body["rows"] = {
                k: r.model_dump(mode="json", exclude_unset=True) for k, r in rows.items()
            }
        async with api(ctx) as client:
            if view:
                found = await _find(client, view)
                return _table(await client.call("PATCH", f"/planning/views/{found}", json=body))
            return _table(await client.call("POST", "/planning/views", json=body))

    @server.tool()
    async def share_planning_view(
        ctx: Context,
        view: View,
        people: Annotated[list[ShareWith] | None, Field(description="People by handle")] = None,
        groups: Annotated[list[ShareWith] | None, Field(description="Groups by name")] = None,
    ) -> dict[str, Any]:
        """Say who sees a saved view you made, and who may change it. It replaces the whole
        list: whoever you leave out stops seeing it, so read `shared_with` first. Each person
        sees only the rows of their own projects. Ask the person before sharing for them."""
        body = {
            "people": [p.model_dump() for p in people or []],
            "groups": [g.model_dump() for g in groups or []],
        }
        async with api(ctx) as client:
            found = await _find(client, view)
            shared = await client.call("PUT", f"/planning/views/{found}/shares", json=body)
        return _summary(shared)
