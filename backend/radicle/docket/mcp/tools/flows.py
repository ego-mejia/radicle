"""Flow tools (RAD-113): read, create, draft and publish flows. Radicle stores and checks
a flow; the agents that follow it run in Claude or Codex, never in Radicle."""

from typing import Annotated, Any

from mcp.server.mcpserver import Context, MCPServer
from pydantic import Field

from radicle.docket.api.schemas.flows import DEFINITION, Every, TriggerKind
from radicle.platform.mcp.api import api

Slug = Annotated[str, Field(description="Flow slug, e.g. ship-a-feature")]
Project = Annotated[
    str | None,
    Field(description="Project key. Leave it out to work on the global templates"),
]
Definition = Annotated[dict[str, Any], Field(description=DEFINITION)]


def _params(project: str | None) -> dict[str, Any]:
    return {"project": project} if project else {}


def _summary(f: dict[str, Any]) -> dict[str, Any]:
    latest = f["latest"]
    return {
        "slug": f["slug"],
        "name": f["name"],
        "description": f["description"],
        "scope": f["scope"],
        "project": f["project"],
        "based_on": f["based_on"],
        "ticket_type": f["ticket_type"],
        "published_version": f["published_version"],
        "latest": {"number": latest["number"], "status": latest["status"]} if latest else None,
    }


def _version(v: dict[str, Any]) -> dict[str, Any]:
    keys = ("number", "status", "note", "created_by", "published_by", "definition")
    return {k: v[k] for k in keys if k in v}


def _trigger(t: dict[str, Any]) -> dict[str, Any]:
    return {k: v for k, v in t.items() if v is not None}


def register(server: MCPServer) -> None:
    @server.tool()
    async def list_flows(ctx: Context, project: Project = None) -> list[dict[str, Any]]:
        """The flows a project uses (its own plus the global templates it has not
        overridden), or the global templates when project is left out."""
        async with api(ctx) as client:
            flows = await client.call("GET", "/flows", params=_params(project))
        return [_summary(f) for f in flows]

    @server.tool()
    async def get_flow(
        ctx: Context,
        slug: Slug,
        project: Project = None,
        version: Annotated[int | None, Field(ge=1, description="Defaults to the newest")] = None,
    ) -> dict[str, Any]:
        """A flow with its versions and one version's definition: the stages (who does
        each, its gate, deliverable, budget and time) and the edges between them. With a
        project, also what starts it there."""
        async with api(ctx) as client:
            flow = await client.call("GET", f"/flows/{slug}", params=_params(project))
            if version is not None:
                path = f"/flows/{slug}/versions/{version}"
                chosen = await client.call("GET", path, params=_params(project))
            else:
                chosen = {**(flow["latest"] or {}), "definition": flow["definition"]}
            trigger = (
                await client.call("GET", f"/flows/{slug}/trigger", params=_params(project))
                if project
                else None
            )
        return {
            **_summary(flow),
            "trigger": trigger and _trigger(trigger),
            "versions": [_version(v) for v in flow["versions"]],
            "version": _version(chosen),
        }

    @server.tool()
    async def create_flow(
        ctx: Context,
        slug: Slug,
        name: Annotated[str, Field(max_length=120)],
        project: Project = None,
        based_on: Annotated[
            str | None, Field(description="A global template's slug to copy into the project")
        ] = None,
        definition: Annotated[dict[str, Any] | None, Field(description=DEFINITION)] = None,
        description: Annotated[str, Field(max_length=1000)] = "",
        ticket_type: Annotated[str | None, Field(description="task, bug or draft")] = None,
    ) -> dict[str, Any]:
        """Create a flow as a v1 draft. Pass project and based_on to give a project its own
        copy of a global template. A person who is a project admin publishes it with
        publish_flow_version."""
        body = {
            "slug": slug,
            "name": name,
            "project": project,
            "based_on": based_on,
            "definition": definition,
            "description": description,
            "ticket_type": ticket_type,
        }
        async with api(ctx) as client:
            return _summary(await client.call("POST", "/flows", json=body))

    @server.tool()
    async def copy_flow(
        ctx: Context,
        slug: Slug,
        name: Annotated[str, Field(max_length=120, description="The copy's name")],
        project: Project = None,
        to: Annotated[
            str | None,
            Field(description="Project key. Leave it out to save it as a template for everyone"),
        ] = None,
        publish: Annotated[bool, Field(description="Only a person may publish")] = False,
    ) -> dict[str, Any]:
        """Copy a flow with its steps, agents and skills: duplicate it in a project, or save
        it as a template that any project can use with any ticket (instance admins only)."""
        body = {"name": name, "to": to, "publish": publish}
        async with api(ctx) as client:
            path = f"/flows/{slug}/copy"
            return _summary(await client.call("POST", path, json=body, params=_params(project)))

    @server.tool()
    async def update_flow(
        ctx: Context,
        slug: Slug,
        definition: Definition,
        project: Project = None,
        note: Annotated[str, Field(max_length=200, description="What changes")] = "",
    ) -> dict[str, Any]:
        """Save a new definition as a draft: it edits the newest version while it is a
        draft, or starts the next one once that is published."""
        body = {"definition": definition, "note": note}
        async with api(ctx) as client:
            path = f"/flows/{slug}/versions"
            return _version(await client.call("POST", path, json=body, params=_params(project)))

    @server.tool()
    async def publish_flow_version(
        ctx: Context, slug: Slug, number: Annotated[int, Field(ge=1)], project: Project = None
    ) -> dict[str, Any]:
        """Publish a draft so tickets follow it. Only a person who is a project admin (an
        instance admin, for a global template) can; agents leave it as a draft."""
        async with api(ctx) as client:
            path = f"/flows/{slug}/versions/{number}/publish"
            return _version(await client.call("POST", path, params=_params(project)))

    @server.tool()
    async def set_flow_trigger(
        ctx: Context,
        slug: Slug,
        project: Annotated[str, Field(description="Project key")],
        kind: TriggerKind,
        every: Annotated[Every | None, Field(description="For schedule")] = None,
        at: Annotated[str | None, Field(description="For schedule: the time, like 09:00")] = None,
        timezone: Annotated[
            str | None, Field(description="For schedule: whose clock, America/Mexico_City")
        ] = None,
        repo: Annotated[
            str | None, Field(description="For GitHub: owner/repo, connected to the project")
        ] = None,
        branch: Annotated[
            str | None, Field(description="For github.push; leave it out for any branch")
        ] = None,
        area: Annotated[str | None, Field(description="Where the tickets it creates go")] = None,
    ) -> dict[str, Any]:
        """Say what starts a flow in a project: manual (a person), schedule, or something on
        GitHub. Each time, Radicle leaves a ticket with the flow running for its agent to
        take. Only a person who is a project admin can, never an agent."""
        body = {
            "kind": kind,
            "every": every,
            "at": at,
            "timezone": timezone,
            "repo": repo,
            "branch": branch,
            "area": area,
        }
        async with api(ctx) as client:
            path = f"/flows/{slug}/trigger"
            return _trigger(await client.call("PUT", path, json=body, params=_params(project)))

    @server.tool()
    async def flow_workflow(
        ctx: Context,
        slug: Slug,
        project: Project = None,
        version: Annotated[int | None, Field(ge=1, description="Defaults to the published")] = None,
    ) -> dict[str, Any]:
        """The flow as the workflow a ticket moves through: To Do, one status per stage,
        Done, and one transition per edge. Each status carries its stage's gate and each
        loop its max_loops, so you know when to ask a person and when to stop looping."""
        params = {**_params(project), **({"version": version} if version else {})}
        async with api(ctx) as client:
            return dict(await client.call("GET", f"/flows/{slug}/workflow", params=params))
