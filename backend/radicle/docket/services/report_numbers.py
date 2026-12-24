"""The numbers of a report (RAD-192, ADR 0079): what Radicle can count about a project or a
closed ticket. A report ends in a page more people read, so tickets with a security level never
count, also for who can see them. Whether a number someone wrote is true: `number_checks`."""

import uuid
from dataclasses import dataclass
from datetime import date, timedelta
from statistics import median
from typing import Any

from sqlalchemy import Select, func, select
from sqlalchemy.ext.asyncio import AsyncSession

from radicle.docket.db.models import (
    Area,
    Comment,
    GitHubItem,
    GitHubKind,
    GitHubLink,
    Milestone,
    MilestoneStatus,
    Status,
    StatusCategory,
    Ticket,
    User,
    Worklog,
)
from radicle.docket.services import search
from radicle.docket.services.access import project_access
from radicle.docket.services.fixes import reopenings
from radicle.docket.services.tickets import load_ticket
from radicle.platform.config import get_settings
from radicle.platform.errors import ValidationFailed

AREAS = 5
MILESTONES = 5
MAX_DAYS = 400


@dataclass(frozen=True)
class Number:
    """A number with where it comes from: `query` gives the tickets it counts or measures."""

    id: str
    value: float
    unit: str  # tickets, days, hours, percent, times
    what: str
    query: str | None = None


def _tickets(user: User, project_id: uuid.UUID) -> Select[Any]:
    return search.base_query(user).where(
        Ticket.project_id == project_id, Ticket.security_level_id.is_(None)
    )


async def count(db: AsyncSession, user: User, query: str) -> int:
    """How many tickets an RQL query gives, without the ones that have a security level."""
    compiled = await search.compile_rql(db, user, query, timezone=get_settings().timezone)
    counted = (
        search.base_query(user)
        .where(compiled.where, Ticket.security_level_id.is_(None))
        .with_only_columns(func.count(), maintain_column_froms=True)
    )
    return int(await db.scalar(counted) or 0)


def _name(value: str) -> str:
    return '"' + value.replace("\\", "\\\\").replace('"', '\\"') + '"'


async def of_project(
    db: AsyncSession, user: User, project: str, start: date, end: date
) -> list[Number]:
    """What happened from one day to another, both included, and how the project is now."""
    access = await project_access(db, user, project)
    days = (end - start).days + 1
    if not 1 <= days <= MAX_DAYS:
        raise ValidationFailed(
            f"The days go from the first to the last, up to {MAX_DAYS}.",
            errors=[{"field": "to", "message": "invalid"}],
        )
    key, pid = access.project.key, access.project.id
    of = f"project = {key}"
    before, last = start - timedelta(days=days), start - timedelta(days=1)

    def within(field: str, since: date = start, until: date = end) -> str:
        return f"{field} >= {since.isoformat()} AND {field} <= {until.isoformat()}"

    closed = f"{of} AND category = done AND {within('resolved')}"
    counted = [
        ("closed", "closed in the period", closed),
        (
            "closed_before",
            f"closed in the {days} days before",
            f"{of} AND category = done AND {within('resolved', before, last)}",
        ),
        ("created", "created in the period", f"{of} AND {within('created')}"),
        ("bugs_created", "bugs reported", f"{of} AND type = bug AND {within('created')}"),
        ("bugs_closed", "bugs closed", f"{closed} AND type = bug"),
        ("open", "open now", f"{of} AND category != done"),
        ("in_progress", "in progress now", f"{of} AND category = in_progress"),
        ("bugs_open", "bugs open now", f"{of} AND type = bug AND category != done"),
        ("blocked", "blocked now", f"{of} AND blocked = true AND category != done"),
        ("late", "open after their due date", f"{of} AND category != done AND due < startOfDay()"),
    ]
    areas = await db.scalars(
        select(Area.name)
        .where(Area.project_id == pid, Area.archived_at.is_(None))
        .order_by(Area.position, Area.name)
    )
    by_area = [(f"area:{a}", f"closed in {a}", f"{closed} AND area = {_name(a)}") for a in areas]
    out = [Number(id, await count(db, user, q), "tickets", what, q) for id, what, q in counted]
    ranked = [Number(id, await count(db, user, q), "tickets", what, q) for id, what, q in by_area]
    out += sorted((n for n in ranked if n.value), key=lambda n: -n.value)[:AREAS]
    out += await _measured(db, user, pid, start, end, closed)
    out += await _milestones(db, user, pid, of)
    return out


async def _measured(
    db: AsyncSession, user: User, pid: uuid.UUID, start: date, end: date, closed: str
) -> list[Number]:
    """What is not a count of tickets: how long they took and the time people logged."""
    compiled = await search.compile_rql(db, user, closed, timezone=get_settings().timezone)
    took = [
        (resolved - created).total_seconds() / 86400
        for created, resolved in await db.execute(
            _tickets(user, pid)
            .where(compiled.where)
            .with_only_columns(Ticket.created_at, Ticket.resolved_at)
        )
        if resolved
    ]
    tz = get_settings().timezone
    day = func.date(func.timezone(tz, Worklog.started_at))
    minutes = await db.scalar(
        select(func.coalesce(func.sum(Worklog.minutes), 0)).where(
            Worklog.ticket_id.in_(_tickets(user, pid).with_only_columns(Ticket.id)),
            Worklog.deleted_at.is_(None),
            day.between(start, end),
        )
    )
    out = []
    if took:
        what = "median days from created to closed, of the ones closed in the period"
        out.append(Number("days_to_close", round(median(took), 1), "days", what, closed))
    if minutes:
        out.append(Number("hours_logged", round(minutes / 60, 1), "hours", "logged in the period"))
    return out


async def _milestones(db: AsyncSession, user: User, pid: uuid.UUID, of: str) -> list[Number]:
    names = await db.scalars(
        select(Milestone.name)
        .where(Milestone.project_id == pid, Milestone.status == MilestoneStatus.open)
        .order_by(Milestone.target_date.asc().nulls_last(), Milestone.name)
        .limit(MILESTONES)
    )
    out = []
    for name in names:
        query = f"{of} AND milestone = {_name(name)}"
        total = await count(db, user, query)
        if not total:
            continue
        done = await count(db, user, f"{query} AND category = done")
        about = f"milestone:{name}"
        out += [
            Number(f"{about}:total", total, "tickets", f"in {name}", query),
            Number(
                f"{about}:done", done, "tickets", f"done in {name}", f"{query} AND category = done"
            ),
            Number(
                f"{about}:left",
                total - done,
                "tickets",
                f"left in {name}",
                f"{query} AND category != done",
            ),
            Number(
                f"{about}:percent", round(100 * done / total, 1), "percent", f"of {name} is done"
            ),
        ]
    return out


async def one_ticket(db: AsyncSession, user: User, key: str) -> Ticket:
    _, ticket = await load_ticket(db, user, key)
    if ticket.security_level_id is not None:
        raise ValidationFailed(
            f"{key} has a security level: what it says can't go in a report.",
            code="restricted_ticket",
            errors=[{"field": "ticket", "message": "invalid"}],
        )
    return ticket


async def of_ticket(db: AsyncSession, user: User, key: str) -> list[Number]:
    """What there is to count in a ticket. What it says is in the ticket itself."""
    ticket = await one_ticket(db, user, key)

    async def total(query: Select[Any]) -> int:
        return int(await db.scalar(query) or 0)

    pull_requests = await total(
        select(func.count())
        .select_from(GitHubLink)
        .join(GitHubItem, GitHubItem.id == GitHubLink.item_id)
        .where(GitHubLink.ticket_id == ticket.id, GitHubItem.kind == GitHubKind.pr.value)
    )
    comments = await total(
        select(func.count()).where(Comment.ticket_id == ticket.id, Comment.deleted_at.is_(None))
    )
    minutes = await total(
        select(func.coalesce(func.sum(Worklog.minutes), 0)).where(
            Worklog.ticket_id == ticket.id, Worklog.deleted_at.is_(None)
        )
    )
    inside = _tickets(user, ticket.project_id).where(Ticket.parent_id == ticket.id)
    counted = inside.with_only_columns(func.count(), maintain_column_froms=True)
    parts = await total(counted)
    done = await total(counted.where(Status.category == StatusCategory.done))
    reopened = (await reopenings(db, [ticket.id])).get(ticket.id, 0)
    out = [
        Number("comments", comments, "times", "comments in it"),
        Number("reopened", reopened, "times", "times it went back from done"),
    ]
    if ticket.resolved_at:
        days = (ticket.resolved_at - ticket.created_at).total_seconds() / 86400
        out.insert(0, Number("days_to_close", round(days, 1), "days", "from created to closed"))
    if ticket.estimate_hours is not None:
        hours = float(ticket.estimate_hours)
        out.append(Number("estimate_hours", hours, "hours", "estimated by hand"))
    if ticket.agent_minutes is not None:
        out.append(
            Number("agent_minutes", ticket.agent_minutes, "minutes", "estimated with agents")
        )
    if minutes:
        out.append(Number("hours_logged", round(minutes / 60, 1), "hours", "logged in it"))
    if pull_requests:
        out.append(Number("pull_requests", pull_requests, "times", "pull requests linked to it"))
    if parts:
        query = f"parent = {key.strip().upper()}"
        out += [
            Number("subtickets", parts, "tickets", "subtickets", query),
            Number(
                "subtickets_done",
                done,
                "tickets",
                "subtickets done",
                f"{query} AND category = done",
            ),
        ]
    return out
