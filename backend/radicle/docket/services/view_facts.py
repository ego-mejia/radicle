"""The figures of a custom view (RAD-178), with the permissions of whoever opens it: a ticket
they can't see never counts, not even in a total."""

import uuid
from collections import defaultdict
from collections.abc import Callable, Iterable, Sequence
from dataclasses import dataclass, field
from datetime import UTC, date, datetime, time, timedelta
from typing import Any
from zoneinfo import ZoneInfo

from sqlalchemy import ColumnElement, or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from radicle.docket.db.models import (
    Area,
    Milestone,
    Project,
    Status,
    StatusCategory,
    Ticket,
    User,
    UserKind,
    Worklog,
)
from radicle.docket.services import search
from radicle.docket.services.view_spec import By, Metric

Key = uuid.UUID | str | None


@dataclass(frozen=True)
class Span:
    """The days of a period, both included."""

    start: date
    end: date

    def has(self, day: date | None) -> bool:
        return day is not None and self.start <= day <= self.end


@dataclass(frozen=True)
class Fact:
    """A ticket, or the time someone logged on it."""

    dims: dict[str, tuple[Key, ...]]
    created: date | None = None
    resolved: date | None = None
    due: date | None = None
    open: bool = False
    logged: date | None = None
    minutes: int = 0


@dataclass
class Facts:
    """What the figures come from, and how each value reads."""

    today: date
    rows: list[Fact]
    names: dict[Key, str] = field(default_factory=dict)
    agents: frozenset[Key] = frozenset()

    def value(self, metric: Metric, span: Span, rows: Iterable[Fact] | None = None) -> float | None:
        """The figure, or None when there is nothing to work it out from."""
        found = self.rows if rows is None else rows
        if metric == "hours":
            return round(sum(f.minutes for f in found if span.has(f.logged)) / 60, 1)
        if metric == "on_time":
            closed = [f for f in found if span.has(f.resolved) and f.due]
            good = sum(1 for f in closed if f.resolved and f.due and f.resolved <= f.due)
            return round(100 * good / len(closed)) if closed else None
        test: dict[str, Callable[[Fact], bool]] = {
            "closed": lambda f: span.has(f.resolved),
            "created": lambda f: span.has(f.created),
            "open": lambda f: f.open,
            "late": lambda f: f.open and f.due is not None and f.due < self.today,
        }
        return sum(1 for f in found if test[metric](f))

    def group(self, by: By | str) -> dict[Key, list[Fact]]:
        """The rows of each person, area, project... A ticket counts once per tag."""
        out: dict[Key, list[Fact]] = defaultdict(list)
        for f in self.rows:
            for key in f.dims[by]:
                out[key].append(f)
        return out


async def load(
    db: AsyncSession,
    user: User,
    where: Sequence[ColumnElement[bool]],
    since: date,
    today: date,
    tz: str,
) -> Facts:
    """The tickets that match and are open, or were made or closed since then, and the time
    logged on the ones that match."""
    zone = ZoneInfo(tz)
    start = datetime.combine(since - timedelta(days=1), time(), UTC)
    dims = (
        Ticket.assignee_id,
        Ticket.area_id,
        Ticket.project_id,
        Ticket.milestone_id,
        Ticket.type,
        Ticket.priority,
        Ticket.tags,
    )

    def of(row: Any, person: uuid.UUID | None) -> dict[str, tuple[Key, ...]]:
        return {
            "assignee": (person,),
            "area": (row.area_id,),
            "project": (row.project_id,),
            "milestone": (row.milestone_id,),
            "type": (row.type.value,),
            "priority": (row.priority.value,),
            "tag": tuple(row.tags) or (None,),
        }

    def day(moment: datetime | None) -> date | None:
        return moment.astimezone(zone).date() if moment else None

    base = search.base_query(user).where(*where)
    tickets = await db.execute(
        base.where(
            or_(
                Status.category != StatusCategory.done,
                Ticket.created_at >= start,
                Ticket.resolved_at >= start,
            )
        ).with_only_columns(
            *dims, Ticket.created_at, Ticket.resolved_at, Ticket.due_date, Status.category
        )
    )
    rows = [
        Fact(
            dims=of(r, r.assignee_id),
            created=day(r.created_at),
            resolved=day(r.resolved_at),
            due=r.due_date,
            open=r.category is not StatusCategory.done,
        )
        for r in tickets
    ]
    logged = await db.execute(
        base.join(Worklog, Worklog.ticket_id == Ticket.id)
        .where(Worklog.deleted_at.is_(None), Worklog.started_at >= start)
        .with_only_columns(*dims, Worklog.user_id, Worklog.started_at, Worklog.minutes)
    )
    # The time is of who logged it, whoever has the ticket now.
    rows += [
        Fact(dims=of(r, r.user_id), logged=day(r.started_at), minutes=r.minutes) for r in logged
    ]
    return await _named(db, Facts(today, rows))


async def _named(db: AsyncSession, facts: Facts) -> Facts:
    def ids(by: str) -> set[Key]:
        return {k for f in facts.rows for k in f.dims[by] if k is not None}

    people = await db.scalars(select(User).where(User.id.in_(ids("assignee"))))
    found = list(people)
    twice = {
        u.display_name for u in found if sum(x.display_name == u.display_name for x in found) > 1
    }
    for u in found:
        facts.names[u.id] = (
            f"{u.display_name} (@{u.handle})" if u.display_name in twice else u.display_name
        )
    facts.agents = frozenset(u.id for u in found if u.kind is UserKind.agent)
    for by, model in (("area", Area), ("milestone", Milestone), ("project", Project)):
        rows = await db.execute(select(model.id, model.name).where(model.id.in_(ids(by))))
        facts.names |= {i: name for i, name in rows}
    return facts
