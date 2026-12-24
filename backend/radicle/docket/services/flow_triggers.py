"""What starts a flow (RAD-197, ADR 0073): a person, a time, or something that happens on
GitHub in a repo connected to the project.

Starting one only leaves work to do: a ticket with the flow running on it, its first stage
assigned to that stage's agent, who takes it over MCP. Radicle runs nothing (ADR 0052). A
trigger acts with the permissions of the project admin who set it, and what stops it from
starting stays in `problem` until it works again.
"""

import logging
from dataclasses import dataclass
from typing import Any
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from sqlalchemy import select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.ext.asyncio import AsyncSession

from radicle.docket.core.permissions import visible_tickets_clause
from radicle.docket.db.models import (
    Area,
    Flow,
    FlowRun,
    FlowRunStatus,
    FlowStepStatus,
    FlowTrigger,
    FlowVersion,
    GitHubConnection,
    GitHubItem,
    GitHubLink,
    Project,
    ProjectRepo,
    ProjectRole,
    ScreenOperation,
    Ticket,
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
from radicle.docket.services.access import access_for, project_access
from radicle.docket.services.estimate_comment import language
from radicle.docket.services.flow_runs import RunView
from radicle.docket.services.flows import FlowView
from radicle.docket.services.github_api import host
from radicle.docket.services.public_form import escape_markdown
from radicle.platform.db.models import OutboxEvent
from radicle.platform.errors import Conflict, Forbidden, ProblemError
from radicle.platform.services import events, queue

log = logging.getLogger("radicle.flow_triggers")

DUE_JOB = "docket_flow_schedule"
MANUAL, SCHEDULE = "manual", "schedule"
KINDS = (MANUAL, SCHEDULE, *github_events.NAMES)
# More than this at once, from one trigger, is a pile nobody is taking.
OPEN_MAX = 20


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


async def _open_runs(db: AsyncSession, trigger: FlowTrigger) -> list[FlowRun]:
    """What this trigger started and has not ended."""
    query = (
        select(FlowRun)
        .join(Ticket, Ticket.id == FlowRun.ticket_id)
        .join(FlowVersion, FlowVersion.id == FlowRun.version_id)
        .join(Flow, Flow.id == FlowVersion.flow_id)
        .where(
            Ticket.project_id == trigger.project_id,
            Ticket.deleted_at.is_(None),
            Flow.slug == trigger.flow,
            FlowRun.status == FlowRunStatus.active,
            FlowRun.trigger["kind"].astext == trigger.kind,
        )
    )
    return list(await db.scalars(query))


def _untaken(run: FlowRun, cause: dict[str, Any]) -> bool:
    """Nobody has begun it, so it will find the new commits, or be this week's, anyway."""
    same = (run.trigger or {}).get("branch") == cause.get("branch")
    return same and len(run.steps) == 1 and run.steps[0].status is FlowStepStatus.ready


async def _linked(db: AsyncSession, owner: User, item: GitHubItem) -> str | None:
    """The ticket the issue or pull request is about, while there is work to do on it and no
    flow running."""
    busy = select(FlowRun.ticket_id).where(FlowRun.status == FlowRunStatus.active)
    found = (
        await db.execute(
            select(Project.key, Ticket.number)
            .join(Ticket, Ticket.project_id == Project.id)
            .join(GitHubLink, GitHubLink.ticket_id == Ticket.id)
            .where(
                GitHubLink.item_id == item.id,
                Ticket.deleted_at.is_(None),
                Ticket.resolved_at.is_(None),
                Ticket.id.not_in(busy),
                visible_tickets_clause(owner),
            )
            .order_by(GitHubLink.created_at, Ticket.number)
            .limit(1)
        )
    ).first()
    return f"{found[0]}-{found[1]}" if found else None


async def _start(
    db: AsyncSession,
    trigger: FlowTrigger,
    cause: dict[str, Any],
    what: str,
    item: GitHubItem | None,
) -> None:
    owner, project = trigger.created_by, await db.get(Project, trigger.project_id)
    if owner is None or not owner.is_active or project is None:
        raise Conflict("Whoever set this trigger is gone.", code="flow_trigger_owner")
    await access_for(db, owner, project, need=ProjectRole.admin, write=True)
    waiting = await _open_runs(db, trigger)
    if item is None and any(_untaken(run, cause) for run in waiting):
        raise Conflict("Its last run still waits for an agent to take it.", code="flow_untaken")
    if len(waiting) >= OPEN_MAX:
        raise Conflict(f"{OPEN_MAX} of its runs have not ended.", code="flow_too_many")
    view = await flows.get_flow(db, owner, trigger.flow, project.key)
    key = await _linked(db, owner, item) if item else None
    if key is None:
        title = " ".join(f"{view.flow.name}: {what}".split())[: fields.TITLE_MAX]
        area = trigger.area.name if trigger.area else None
        md = _why(view, cause)
        key = await _create(db, owner, project.key, view, area=area, title=title, md=md)
        if item is not None:
            _, ticket = await tickets.load_ticket(db, owner, key)
            values = {"ticket_id": ticket.id, "item_id": item.id}
            await db.execute(insert(GitHubLink).values(values).on_conflict_do_nothing())
    await flow_runs.start_run(db, owner, key, trigger.flow, trigger=cause)


async def _fire(
    db: AsyncSession,
    trigger: FlowTrigger,
    cause: dict[str, Any],
    what: str,
    item: GitHubItem | None = None,
) -> None:
    """All or nothing: what goes wrong stays with the trigger, for a project admin to see."""
    slug = trigger.flow
    try:
        async with db.begin_nested():
            await _start(db, trigger, cause, what, item)
        trigger.problem, trigger.last_run_at = None, utcnow()
    except ProblemError as exc:
        log.info("The trigger of flow %s did not start it: %s", slug, exc.detail)
        trigger.problem = exc.code
    await db.flush()


WHY = {
    "en": {
        SCHEDULE: "The flow {flow} started this on its schedule.",
        github_events.PUSH: "The flow {flow} started this after a push to `{branch}` in {repo}.",
        github_events.PR_OPENED: "The flow {flow} started this when a pull request was opened in "
        "{repo}.",
        github_events.PR_CLOSED: "The flow {flow} started this when a pull request was closed in "
        "{repo}.",
        github_events.ISSUE_OPENED: "The flow {flow} started this when an issue was opened in "
        "{repo}.",
    },
    "es": {
        SCHEDULE: "Lo arrancó el flujo {flow}, por su horario.",
        github_events.PUSH: "Lo arrancó el flujo {flow}, por un push a `{branch}` en {repo}.",
        github_events.PR_OPENED: "Lo arrancó el flujo {flow}, por un PR que se abrió en {repo}.",
        github_events.PR_CLOSED: "Lo arrancó el flujo {flow}, por un PR que se cerró en {repo}.",
        github_events.ISSUE_OPENED: "Lo arrancó el flujo {flow}, por un issue nuevo en {repo}.",
    },
}


def _why(view: FlowView, cause: dict[str, Any]) -> str:
    """The new ticket's description, in the language of the flow."""
    text = WHY[language(f"{view.flow.name} {view.flow.description}")][cause["kind"]]
    said = {k: escape_markdown(str(v)) for k, v in cause.items() if k != "branch"}
    branch = str(cause.get("branch")).replace("`", "")
    line = text.format(flow=escape_markdown(view.flow.name), branch=branch, repo=said.get("repo"))
    return f"{line}\n\n{cause['url']}" if cause.get("url") else line


# --- GitHub --------------------------------------------------------------------------------


def _wants(trigger: FlowTrigger, data: dict[str, Any]) -> bool:
    config = trigger.config
    if config["repo"].lower() != str(data["repo"]).lower():
        return False
    return config.get("branch") in (None, data.get("branch"))


async def _item(db: AsyncSession, trigger: FlowTrigger, data: dict[str, Any]) -> GitHubItem | None:
    if "number" not in data:
        return None
    return await db.scalar(
        select(GitHubItem)
        .join(GitHubConnection, GitHubConnection.id == GitHubItem.connection_id)
        .join(ProjectRepo, ProjectRepo.id == GitHubConnection.repo_id)
        .where(
            ProjectRepo.project_id == trigger.project_id,
            GitHubConnection.full_name == data["repo"],
            GitHubItem.number == data["number"],
        )
    )


def _told(name: str, data: dict[str, Any]) -> tuple[dict[str, Any], str]:
    """What is kept of the event, and how it goes in a title."""
    cause: dict[str, Any] = {"kind": name, "repo": data["repo"]}
    if name == github_events.PUSH:
        url = f"https://{host()}/{data['repo']}/commit/{data['sha']}"
        cause |= {"branch": data["branch"], "sha": data["sha"][:7], "url": url}
        return cause, f"{data['branch']} {data['sha'][:7]}"
    cause |= {"number": data["number"], "url": data["url"]}
    kind = "issue" if name == github_events.ISSUE_OPENED else "PR"
    return cause, f"{kind} #{data['number']}, {data['title']}"


@events.subscriber
async def _on_event(db: AsyncSession, _: OutboxEvent, published: list[events.PublicEvent]) -> None:
    for public in published:
        if public.name not in github_events.NAMES:
            continue
        query = (
            select(FlowTrigger)
            .join(Project, Project.id == FlowTrigger.project_id)
            .where(FlowTrigger.kind == public.name, Project.key == public.scope["project"])
            .order_by(FlowTrigger.created_at)
        )
        for trigger in list(await db.scalars(query)):
            if _wants(trigger, public.data):
                cause, what = _told(public.name, public.data)
                await _fire(db, trigger, cause, what, await _item(db, trigger, public.data))


# --- the clock -----------------------------------------------------------------------------


@queue.handler(DUE_JOB)
async def start_due(db: AsyncSession, **_: Any) -> None:
    """Every minute. One that came due while Radicle was off starts once, when it is back."""
    now = utcnow()
    due = await db.scalars(
        select(FlowTrigger)
        .where(FlowTrigger.next_run_at <= now)
        .order_by(FlowTrigger.next_run_at)
        .with_for_update(of=FlowTrigger, skip_locked=True)
    )
    for trigger in list(due):
        config = trigger.config
        trigger.next_run_at = flow_schedule.next_after(now, **config)
        day = now.astimezone(ZoneInfo(config["timezone"])).date().isoformat()
        cause = {"kind": SCHEDULE, "every": config["every"], "at": config["at"]}
        await _fire(db, trigger, cause, day)
