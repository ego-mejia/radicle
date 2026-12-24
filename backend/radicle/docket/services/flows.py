"""Flows (RAD-113): global templates and project flows, each with versions.

- Global templates (no project): everyone signed in reads them; instance admins draft them;
  a person who administers the instance publishes them.
- A project's flows: its viewers read them (others get 404, like the rest of a project);
  members draft them, people and agents alike; a person who is a project admin publishes.

A project sees its own flows plus the global templates it has not overridden: its own flow
with a template's slug overrides that template. Radicle stores and checks flows; the user's
agents follow them over MCP, and Radicle never runs them (RAD-205).
"""

import re
import unicodedata
from dataclasses import dataclass
from datetime import datetime
from typing import Any

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from radicle.docket.db.models import (
    Flow,
    FlowVersion,
    FlowVersionStatus,
    Project,
    ProjectRole,
    Skill,
    TicketType,
    User,
    UserKind,
    utcnow,
)
from radicle.docket.services import flow_graph
from radicle.docket.services.access import project_access
from radicle.docket.services.flow_workflow import FlowWorkflow, to_workflow
from radicle.platform.errors import Conflict, Forbidden, NotFound, ValidationFailed

_SLUG = re.compile(r"^[a-z0-9]+(-[a-z0-9]+)*$")


@dataclass(frozen=True)
class FlowView:
    flow: Flow
    versions: list[FlowVersion]  # newest first
    based_on: str | None = None  # slug of the template it overrides

    @property
    def latest(self) -> FlowVersion | None:
        return self.versions[0] if self.versions else None

    @property
    def published(self) -> FlowVersion | None:
        return next((v for v in self.versions if v.status is FlowVersionStatus.published), None)


def _invalid(message: str, field: str, code: str = "invalid_flow") -> ValidationFailed:
    return ValidationFailed(message, code=code, errors=[{"field": field, "message": message}])


async def _scope(
    db: AsyncSession, user: User, project: str | None, *, write: bool = False, publish: bool = False
) -> Project | None:
    """The project the call is about (None: the global templates), once the user may act."""
    if publish and user.kind is not UserKind.human:
        raise Forbidden(
            "Only a person publishes a flow; save it as a draft and a person publishes it.",
            code="flow_publish_forbidden",
        )
    if project is None:
        if (write or publish) and not user.is_instance_admin:
            raise Forbidden(
                "Only instance admins change the global templates. To make a flow for one "
                "project, pass its key as project.",
                code="flow_global_forbidden",
            )
        return None
    need = ProjectRole.admin if publish else ProjectRole.member if write else ProjectRole.viewer
    access = await project_access(db, user, project, need=need, write=write or publish)
    return access.project


async def _views(db: AsyncSession, flows: list[Flow]) -> list[FlowView]:
    ids = [f.id for f in flows]
    versions: dict[Any, list[FlowVersion]] = {i: [] for i in ids}
    for v in await db.scalars(
        select(FlowVersion).where(FlowVersion.flow_id.in_(ids)).order_by(FlowVersion.number.desc())
    ):
        versions[v.flow_id].append(v)
    parents = {f.based_on_id for f in flows if f.based_on_id}
    slugs = dict((await db.execute(select(Flow.id, Flow.slug).where(Flow.id.in_(parents)))).all())
    return [
        FlowView(f, versions[f.id], slugs.get(f.based_on_id) if f.based_on_id else None)
        for f in flows
    ]


async def list_flows(db: AsyncSession, user: User, project: str | None) -> list[FlowView]:
    proj = await _scope(db, user, project)
    flows = list(await db.scalars(select(Flow).where(Flow.project_id.is_(None))))
    if proj is not None:
        own = list(await db.scalars(select(Flow).where(Flow.project_id == proj.id)))
        mine = {f.slug for f in own}
        flows = own + [f for f in flows if f.slug not in mine]
    return await _views(db, sorted(flows, key=lambda f: f.name.lower()))


async def _find(db: AsyncSession, slug: str, project: Project | None) -> Flow | None:
    where = Flow.project_id == project.id if project else Flow.project_id.is_(None)
    return await db.scalar(select(Flow).where(Flow.slug == slug, where))


async def get_flow(db: AsyncSession, user: User, slug: str, project: str | None) -> FlowView:
    """A project's own flow, or else the global template with that slug."""
    proj = await _scope(db, user, project)
    flow = (await _find(db, slug, proj) if proj else None) or await _find(db, slug, None)
    if flow is None:
        where = f"in {proj.key} or " if proj else ""
        raise NotFound(
            f"No flow '{slug}' {where}among the global templates. GET /api/v1/flows lists them.",
            code="flow_not_found",
        )
    return (await _views(db, [flow]))[0]


async def editable(db: AsyncSession, user: User, slug: str, project: str | None) -> FlowView:
    """The flow to change: the project's own, never a template seen through the project."""
    await _scope(db, user, project, write=True)
    view = await get_flow(db, user, slug, project)
    if project is not None and view.flow.project_id is None:
        raise Conflict(
            f"{project} uses the global template '{slug}'. Make {project}'s own copy with "
            f'POST /api/v1/flows and {{"project": "{project}", "based_on": "{slug}"}}.',
            code="flow_is_global",
        )
    return view


def get_version(view: FlowView, number: int) -> FlowVersion:
    version = next((v for v in view.versions if v.number == number), None)
    if version is None:
        raise NotFound(f"Flow '{view.flow.slug}' has no v{number}.", code="flow_version_not_found")
    return version


def workflow_of(view: FlowView, number: int | None = None) -> tuple[FlowVersion, FlowWorkflow]:
    """A version as a ticket workflow: the one asked for, else the published one, else the
    newest draft."""
    version = get_version(view, number) if number else view.published or view.latest
    if version is None:  # pragma: no cover - every flow is created with v1
        raise NotFound(f"Flow '{view.flow.slug}' has no versions.", code="flow_version_not_found")
    kind = TicketType(view.flow.ticket_type) if view.flow.ticket_type else TicketType.task
    return version, to_workflow(flow_graph.parse(version.definition), kind)


async def checked(db: AsyncSession, raw: dict[str, Any]) -> dict[str, Any]:
    """The definition with its defaults, once its agents and skills exist."""
    d = flow_graph.parse(raw)
    for i, s in enumerate(d.stages):
        field = f"definition.stages.{i}"
        if s.agent:
            kind = await db.scalar(select(User.kind).where(User.handle == s.agent))
            if kind is not UserKind.agent:
                raise _invalid(
                    f"Stage '{s.key}' names @{s.agent}, who is not an agent. "
                    "GET /api/v1/agents lists them.",
                    f"{field}.agent",
                )
        for slug in s.skills:
            if not await db.scalar(select(Skill.id).where(Skill.slug == slug)):
                raise _invalid(
                    f"Stage '{s.key}' uses the skill '{slug}', which does not exist. "
                    "GET /api/v1/skills lists them.",
                    f"{field}.skills",
                )
    return d.dump()


async def changed(
    db: AsyncSession, definition: dict[str, Any], changes: dict[str, dict[str, Any]]
) -> dict[str, Any]:
    """The definition with another agent, skills or instructions in some of its stages."""
    d = flow_graph.parse(definition)
    known = [s.key for s in d.stages]
    for key in changes:
        if key not in known:
            raise _invalid(
                f"The flow has no stage '{key}'. Its stages: {', '.join(known)}.", "changes"
            )
    raw = d.dump()
    for stage in raw["stages"]:
        stage.update(changes.get(stage["key"], {}))
    return await checked(db, raw)


async def _free_slug(db: AsyncSession, name: str, project: Project | None) -> str:
    plain = unicodedata.normalize("NFKD", name).encode("ascii", "ignore").decode().lower()
    base = re.sub(r"[^a-z0-9]+", "-", plain)[:56].strip("-") or "flow"
    slug, n = base, 1
    while await _find(db, slug, project):
        n += 1
        slug = f"{base}-{n}"
    return slug


async def copy_flow(
    db: AsyncSession, by: User, source: FlowView, *, name: str, to: str | None, live: bool
) -> FlowView:
    """The same steps as another flow: in a project, or as a template for everyone when `to`
    is None. It copies the published version, or the draft if there is none. `live` publishes
    it at once, for a person who may."""
    version = source.published or source.latest
    if version is None:  # pragma: no cover - every flow is created with v1
        raise NotFound(f"Flow '{source.flow.slug}' has no versions.", code="flow_version_not_found")
    proj = await _scope(db, by, to, write=True, publish=live)
    view = await create_flow(
        db,
        by,
        slug=await _free_slug(db, name, proj),
        name=name,
        description=source.flow.description,
        ticket_type=source.flow.ticket_type,
        project=proj.key if proj else None,
        definition=version.definition,
        note=f"{source.flow.name} v{version.number}",
    )
    if live:
        await publish(db, view, view.versions[0], by, to)
    return view


async def create_flow(
    db: AsyncSession,
    by: User,
    *,
    slug: str,
    name: str,
    description: str = "",
    ticket_type: str | None = None,
    project: str | None = None,
    based_on: str | None = None,
    definition: dict[str, Any] | None = None,
    note: str = "",
) -> FlowView:
    proj = await _scope(db, by, project, write=True)
    slug = slug.strip().lower()
    if not _SLUG.match(slug) or len(slug) > 60:
        raise _invalid("Use lowercase letters, numbers and dashes, like ship-a-feature.", "slug")
    if not name.strip():
        raise _invalid("Give the flow a name.", "name")
    if ticket_type is not None and ticket_type not in TicketType.__members__:
        raise _invalid(f"ticket_type is one of: {', '.join(TicketType)}.", "ticket_type")
    if await _find(db, slug, proj):
        where = proj.key if proj else "the global templates"
        raise Conflict(f"There is already a flow '{slug}' in {where}.", code="duplicate_flow")
    parent: Flow | None = None
    if based_on is not None:
        if proj is None:
            raise _invalid(
                "based_on copies a global template into a project; pass project.", "based_on"
            )
        parent = await _find(db, based_on, None)
        if parent is None:
            raise _invalid(
                f"No global template '{based_on}'. GET /api/v1/flows lists them.", "based_on"
            )
        source = (await _views(db, [parent]))[0]
        copy = source.published or source.latest
        definition = definition or (copy.definition if copy else None)
    if definition is None:
        raise _invalid("Send a definition, or based_on to copy a global template.", "definition")
    flow = Flow(
        slug=slug,
        name=name.strip()[:120],
        description=description.strip()[:1000],
        ticket_type=ticket_type,
        project_id=proj.id if proj else None,
        based_on_id=parent.id if parent else None,
        created_by_id=by.id,
    )
    db.add(flow)
    await db.flush()
    await db.refresh(flow, ["project", "created_by"])
    version = await _add_version(db, flow, by, await checked(db, definition), note)
    return FlowView(flow, [version], parent.slug if parent else None)


async def _add_version(
    db: AsyncSession, flow: Flow, by: User, definition: dict[str, Any], note: str
) -> FlowVersion:
    last = await db.scalar(
        select(func.max(FlowVersion.number)).where(FlowVersion.flow_id == flow.id)
    )
    version = FlowVersion(
        flow_id=flow.id,
        number=(last or 0) + 1,
        definition=definition,
        note=note.strip()[:200],
        status=FlowVersionStatus.draft,
        created_by_id=by.id,
    )
    db.add(version)
    await db.flush()
    await db.refresh(version, ["created_by", "published_by"])
    return version


async def save_draft(
    db: AsyncSession,
    view: FlowView,
    by: User,
    definition: dict[str, Any],
    note: str,
    *,
    since: datetime | None = None,
) -> FlowVersion:
    """Edit the newest version while it is a draft; once published, start a new draft. With
    `since`, the `updated_at` the change started from, nobody's later change is lost."""
    if since is not None and view.flow.updated_at != since:
        raise Conflict(
            f"Flow '{view.flow.slug}' changed while you were editing it. Get it again and "
            "apply your change on top.",
            code="flow_changed",
        )
    clean = await checked(db, definition)
    view.flow.updated_at = utcnow()
    latest = view.latest
    if latest is not None and latest.status is FlowVersionStatus.draft:
        latest.definition = clean
        latest.note = note.strip()[:200] or latest.note
        await db.flush()
        return latest
    return await _add_version(db, view.flow, by, clean, note)


async def publish(
    db: AsyncSession, view: FlowView, version: FlowVersion, by: User, project: str | None
) -> FlowVersion:
    """Tickets follow this version from now on. A person who administers the project
    (or the instance, for a global template) publishes."""
    await _scope(db, by, project, publish=True)
    if version.status is not FlowVersionStatus.draft:
        raise Conflict(f"v{version.number} is already published.", code="flow_already_published")
    version.status = FlowVersionStatus.published
    version.published_by_id = by.id
    version.published_at = utcnow()
    await db.flush()
    await db.refresh(version, ["published_by"])
    return version
