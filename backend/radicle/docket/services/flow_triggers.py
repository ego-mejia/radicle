"""What starts a flow (RAD-197, ADR 0073): a person, a time, or something that happens on
GitHub in a repo connected to the project.

Starting one only leaves work to do: a ticket with the flow running on it, its first stage
assigned to that stage's agent, who takes it over MCP. Radicle runs nothing (ADR 0052). A
trigger acts with the permissions of the project admin who set it, and what stops it from
starting stays in `problem` until it works again.
"""

from dataclasses import dataclass
from typing import Any
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from radicle.docket.db.models import (
    Area,
    FlowTrigger,
    Project,
    ProjectRole,
    ScreenOperation,
    TicketType,
    User,
    UserKind,
    utcnow,
)
from radicle.docket.services import (
    flow_runs,
    flow_schedule,
    flows,
    github,
    github_events,
    screens,
    tickets,
)
from radicle.docket.services import ticket_fields as fields
from radicle.docket.services.access import project_access
from radicle.docket.services.flow_runs import RunView
from radicle.docket.services.flows import FlowView
from radicle.platform.errors import Conflict, Forbidden

MANUAL, SCHEDULE = "manual", "schedule"
KINDS = (MANUAL, SCHEDULE, *github_events.NAMES)


@dataclass(frozen=True)
class NewTrigger:
    kind: str
    every: str | None = None
    at: str | None = None
    timezone: str | None = None
    repo: str | None = None
    branch: str | None = None
    area: str | None = None


# --- what is set ---------------------------------------------------------------------------


async def _of(db: AsyncSession, project: Project, slug: str) -> FlowTrigger | None:
    return await db.scalar(
        select(FlowTrigger).where(FlowTrigger.project_id == project.id, FlowTrigger.flow == slug)
    )


async def get(db: AsyncSession, user: User, slug: str, project: str) -> FlowTrigger | None:
    """None: people start it by hand."""
    access = await project_access(db, user, project)
    await flows.get_flow(db, user, slug, project)
    return await _of(db, access.project, slug)


def _schedule(wanted: NewTrigger) -> dict[str, Any]:
    if wanted.every not in flow_schedule.EVERY:
        days = ", ".join(flow_schedule.EVERY)
        raise fields.invalid("every", "invalid", f"Say when it runs, one of: {days}.")
    if not wanted.at:
        raise fields.invalid("at", "required", "Say the time it runs at, like 09:00.")
    name = wanted.timezone or "UTC"
    try:
        ZoneInfo(name)
    except (ZoneInfoNotFoundError, ValueError):
        raise fields.invalid(
            "timezone", "invalid", f"'{name}' is not a time zone. Use one like America/Mexico_City."
        ) from None
    return {"every": wanted.every, "at": wanted.at, "timezone": name}


async def _github(db: AsyncSession, project: Project, wanted: NewTrigger) -> dict[str, Any]:
    names = {c.full_name.lower(): c.full_name for c in await github.connections(db, project)}
    repo = names.get((wanted.repo or "").strip().lower())
    if repo is None:
        known = ", ".join(names.values()) or "none yet"
        raise fields.invalid(
            "repo",
            "invalid",
            f"Pick a repo of {project.key} that is connected to GitHub: {known}. A project admin "
            "connects one in the project's GitHub tab.",
        )
    branch = (wanted.branch or "").strip() if wanted.kind == github_events.PUSH else ""
    return {"repo": repo, "branch": branch or None}


def _type(view: FlowView) -> TicketType:
    return TicketType(view.flow.ticket_type) if view.flow.ticket_type else TicketType.task


async def _area(
    db: AsyncSession, project: Project, view: FlowView, name: str | None
) -> Area | None:
    """Where the tickets it creates go, as the project asks when a person creates one."""
    area = await fields.resolve_area(db, project, name) if name else None
    form = await screens.form_schema(db, project, _type(view), ScreenOperation.create)
    if not form.from_screen:
        fields.require_area(_type(view), area)
    return area


async def save(
    db: AsyncSession, user: User, slug: str, project: str, wanted: NewTrigger
) -> FlowTrigger | None:
    """Say what starts the flow in the project; by hand takes away what was set. A project
    admin does it, never an agent: from then on work appears without anyone asking."""
    access = await project_access(db, user, project, need=ProjectRole.admin, write=True)
    if user.kind is not UserKind.human:
        raise Forbidden(
            "Only a person says what starts a flow by itself. Start it with run_flow_now, or ask "
            "a project admin.",
            code="flow_trigger_forbidden",
        )
    view = await flows.get_flow(db, user, slug, project)
    trigger = await _of(db, access.project, slug)
    if wanted.kind == MANUAL:
        if trigger is not None:
            await db.delete(trigger)
            await db.flush()
        return None
    if view.published is None:
        raise Conflict(
            f"Flow '{slug}' has no published version to run. Publish it first.",
            code="flow_not_published",
        )
    if wanted.kind == SCHEDULE:
        config = _schedule(wanted)
    else:
        config = await _github(db, access.project, wanted)
    if trigger is None:
        trigger = FlowTrigger(project_id=access.project.id, flow=view.flow.slug)
        db.add(trigger)
    trigger.kind, trigger.config = wanted.kind, config
    trigger.area = await _area(db, access.project, view, wanted.area)
    trigger.created_by, trigger.problem = user, None
    due = wanted.kind == SCHEDULE
    trigger.next_run_at = flow_schedule.next_after(utcnow(), **config) if due else None
    await db.flush()
    return trigger


# --- starting ------------------------------------------------------------------------------


async def _create(
    db: AsyncSession,
    user: User,
    project: str,
    view: FlowView,
    *,
    area: str | None,
    title: str,
    md: str = "",
) -> str:
    """The ticket the work happens on, for a flow that starts without one."""
    access = await project_access(db, user, project, write=True, permission="ticket.create")
    new = tickets.NewTicket(type=_type(view), title=title, description_md=md, area=area)
    ticket = await tickets.create_ticket(db, access, new)
    return f"{access.project.key}-{ticket.number}"


async def run_now(
    db: AsyncSession,
    user: User,
    slug: str,
    project: str,
    *,
    ticket: str | None = None,
    title: str | None = None,
    area: str | None = None,
    changes: dict[str, dict[str, Any]] | None = None,
) -> RunView:
    """Start it by hand: on a ticket, or on a new one that says what there is to do."""
    if not ticket:
        view = await flows.get_flow(db, user, slug, project)
        ticket = await _create(db, user, project, view, area=area, title=title or "")
    return await flow_runs.start_run(db, user, ticket, slug, changes)
