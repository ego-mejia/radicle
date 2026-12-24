"""Estimated against real (RAD-190, ADR 0069): how long closed tickets took, and what that says
about an estimate.

Plain arithmetic, the same as the calibrated-estimate skill: no model is called (ADR 0052).
People estimate in hours of hand work; big tickets compress, so the real time follows a curve,
minutes = 2^a * estimate^b, fitted on closed tickets. P50 is the likely time and P90 the one
nine of ten tickets stay under.
"""

import math
from collections import defaultdict
from collections.abc import Iterable
from dataclasses import dataclass
from datetime import datetime
from decimal import Decimal
from typing import Any, Literal

from sqlalchemy import func, select
from sqlalchemy.dialects.postgresql import distinct_on
from sqlalchemy.ext.asyncio import AsyncSession

from radicle.docket.db.models import (
    Area,
    Milestone,
    Project,
    Resolution,
    Status,
    StatusCategory,
    Ticket,
    TicketStatusPeriod,
    TicketType,
    User,
)
from radicle.docket.services import search
from radicle.docket.services.ticket_fields import AGENT_MINUTES_MAX

MIN_FIT = 8  # closed tickets a curve needs before it replaces the starting one
MIN_GROUP = 5  # closed tickets a group needs before it says anything about a new estimate
MAX_SPREAD = 2.0  # a P90 over four times the P50 (2^2) is noise, not a calibration
MIN_SPREAD = 0.5
MIN_MINUTES = 1.0  # less than a minute in progress: it was closed in bulk, nobody timed it
NEWEST = 500
SURE = 1.64  # a group's difference has to be this many standard errors away from none
STEP_FROM, FACTOR_RANGE = 0.2, (0.5, 2.0)
WORTH_ASKING = 1.0  # hours; a smaller change is not worth a person's decision

Source = Literal["project", "instance", "starting"]


@dataclass(frozen=True)
class Calibration:
    source: Source
    cases: int
    a: float
    b: float
    spread: float  # log2 distance from the P50 to the P90

    def likely(self, hours: float) -> float:
        return float(2 ** (self.a + self.b * math.log2(hours * 60)))

    def most(self, hours: float) -> float:
        return float(self.likely(hours) * 2 ** max(self.spread, MIN_SPREAD))

    def minutes(self, hours: float) -> tuple[int, int]:
        """P50 and P90, in whole minutes."""
        likely = min(max(1, round(self.likely(hours))), AGENT_MINUTES_MAX)
        return likely, min(max(likely, round(self.most(hours))), AGENT_MINUTES_MAX)


# The first 15 tickets measured with agents, from the calibrated-estimate skill.
STARTING = Calibration("starting", 15, 0.053, 0.518, 1.149)


@dataclass(frozen=True)
class Case:
    """A closed ticket with an estimate and a real time."""

    key: str
    title: str
    area: str | None
    milestone: str | None
    type: str
    tags: tuple[str, ...]
    hours: float  # estimated
    minutes: float  # real
    logged: bool  # from its worklogs; if not, from the time in its first in-progress status
    resolved_at: datetime | None

    def values(self, by: str) -> tuple[str, ...]:
        if by == "tag":
            return self.tags
        value = {"area": self.area, "type": self.type, "milestone": self.milestone}[by]
        return (value,) if value else ()


@dataclass(frozen=True)
class Closed:
    cases: list[Case]
    without_time: int  # estimated, but closed without a time anyone could measure
    without_estimate: int


@dataclass(frozen=True)
class Group:
    """Tickets alike: a typical one, and how many times its normal time it took."""

    by: str
    name: str
    cases: int
    expected: float  # minutes its estimate normally takes in this project
    real: float  # minutes it took
    sure: bool  # enough tickets, and different enough from the rest, to act on it

    @property
    def factor(self) -> float:
        return self.real / self.expected


def percentile(values: list[float], p: float) -> float:
    ordered = sorted(values)
    at = (len(ordered) - 1) * p
    low = int(at)
    high = min(low + 1, len(ordered) - 1)
    return ordered[low] + (ordered[high] - ordered[low]) * (at - low)


def _mean(values: list[float]) -> float:
    return sum(values) / len(values)


def fit(cases: list[Case], source: Source) -> Calibration | None:
    """The curve of these tickets, or None when they are too few or too scattered to trust."""
    if len(cases) < MIN_FIT:
        return None
    x = [math.log2(c.hours * 60) for c in cases]
    y = [math.log2(c.minutes) for c in cases]
    mx, my = _mean(x), _mean(y)
    sxx = sum((v - mx) ** 2 for v in x)
    b = sum((v - mx) * (w - my) for v, w in zip(x, y, strict=True)) / sxx if sxx else 0.0
    a = my - b * mx
    spread = percentile([w - (a + b * v) for v, w in zip(x, y, strict=True)], 0.9)
    if b <= 0 or spread > MAX_SPREAD:
        return None
    return Calibration(source, len(cases), a, b, spread)


async def closed(
    db: AsyncSession,
    user: User,
    ticket_filter: Any = None,
    *,
    since: datetime | None = None,
    until: datetime | None = None,
) -> Closed:
    """The newest closed tickets the user can see, with what each one was estimated and took.

    The real time is what people logged; without worklogs, the time in the first in-progress
    status of its workflow, so waiting for a review does not count as work.
    """
    query = (
        search.base_query(user)
        .outerjoin(Area, Area.id == Ticket.area_id)
        .outerjoin(Milestone, Milestone.id == Ticket.milestone_id)
        .where(
            Status.category == StatusCategory.done,
            Ticket.resolution == Resolution.done,
            Ticket.type != TicketType.draft,
        )
        .order_by(Ticket.resolved_at.desc().nulls_last(), Ticket.id)
        .limit(NEWEST)
    )
    if ticket_filter is not None:
        query = query.where(ticket_filter)
    if since is not None:
        query = query.where(Ticket.resolved_at >= since)
    if until is not None:
        query = query.where(Ticket.resolved_at < until)
    rows = (
        await db.execute(
            query.with_only_columns(
                Ticket.id,
                Project.key,
                Ticket.number,
                Ticket.title,
                Area.name,
                Milestone.name,
                Ticket.type,
                Ticket.tags,
                Ticket.estimate_hours,
                Ticket.time_spent_minutes,
                Ticket.resolved_at,
            )
        )
    ).all()
    estimated = [r for r in rows if r.estimate_hours]
    worked = await _worked(db, [r.id for r in estimated if not r.time_spent_minutes])
    cases = []
    for r in estimated:
        minutes = float(r.time_spent_minutes or worked.get(r.id, 0))
        if minutes < MIN_MINUTES:
            continue
        cases.append(
            Case(
                key=f"{r[1]}-{r.number}",
                title=r.title,
                area=r[4],
                milestone=r[5],
                type=r.type.value,
                tags=tuple(r.tags),
                hours=float(r.estimate_hours),
                minutes=minutes,
                logged=bool(r.time_spent_minutes),
                resolved_at=r.resolved_at,
            )
        )
    return Closed(cases, len(estimated) - len(cases), len(rows) - len(estimated))


async def _worked(db: AsyncSession, ids: list[Any]) -> dict[Any, float]:
    """Minutes each ticket spent in the first in-progress status of its workflow."""
    if not ids:
        return {}
    first = (
        select(Status.id)
        .where(Status.category == StatusCategory.in_progress)
        .ext(distinct_on(Status.project_id, Status.ticket_type))
        .order_by(Status.project_id, Status.ticket_type, Status.position)
    )
    spent = func.extract("epoch", TicketStatusPeriod.exited_at - TicketStatusPeriod.entered_at)
    rows = await db.execute(
        select(TicketStatusPeriod.ticket_id, func.sum(spent) / 60)
        .where(
            TicketStatusPeriod.ticket_id.in_(ids),
            TicketStatusPeriod.status_id.in_(first),
            TicketStatusPeriod.exited_at.is_not(None),
        )
        .group_by(TicketStatusPeriod.ticket_id)
    )
    return {ticket_id: float(minutes) for ticket_id, minutes in rows}


async def choose(db: AsyncSession, user: User, cases: list[Case]) -> Calibration:
    """The project's own curve when its tickets make one, then the curve of every project the
    user sees, then the starting one. It always says which."""
    own = fit(cases, "project")
    if own is not None:
        return own
    return fit((await closed(db, user)).cases, "instance") or STARTING


def ratio(case: Case, calibration: Calibration) -> float:
    """log2 of how many times its likely time the ticket took."""
    return math.log2(case.minutes / calibration.likely(case.hours))


def groups(cases: list[Case], calibration: Calibration, by: str) -> list[Group]:
    """The tickets by area, type, tag or milestone, against what is normal in their project:
    a typical ticket (geometric mean, so one forgotten in progress does not decide)."""
    if not cases:
        return []
    normal = _mean([ratio(c, calibration) for c in cases])
    found: dict[str, list[Case]] = defaultdict(list)
    for c in cases:
        for name in c.values(by):
            found[name].append(c)
    out = []
    for name, members in found.items():
        off = [ratio(c, calibration) - normal for c in members]
        mean = _mean(off)
        real = _mean([math.log2(c.minutes) for c in members])
        out.append(
            Group(
                by=by,
                name=name,
                cases=len(members),
                expected=2 ** (real - mean),
                real=2**real,
                sure=_sure(off, mean),
            )
        )
    return sorted(out, key=lambda g: (-g.factor, g.name))


def _sure(off: list[float], mean: float) -> bool:
    if len(off) < MIN_GROUP:
        return False
    deviation = math.sqrt(sum((v - mean) ** 2 for v in off) / (len(off) - 1))
    return abs(mean) >= SURE * deviation / math.sqrt(len(off))


def similar(
    cases: list[Case],
    calibration: Calibration,
    *,
    area: str | None,
    type: str,
    tags: Iterable[str] = (),
) -> Group | None:
    """The narrowest group the ticket belongs to that has enough closed tickets."""
    mine: dict[str, set[str | None]] = {"area": {area}, "type": {type}, "tag": set(tags)}
    fits = [
        g
        for by, names in mine.items()
        for g in groups(cases, calibration, by)
        if g.name in names and g.cases >= MIN_GROUP
    ]
    return min(fits, key=lambda g: (g.cases, g.by), default=None)


def suggested_hours(hours: float, group: Group | None) -> Decimal | None:
    """The estimate that would make tickets like it take their normal time; None when the
    difference is small, or when the group does not have enough tickets to be sure."""
    if group is None or not group.sure or abs(group.factor - 1) < STEP_FROM:
        return None
    low, high = FACTOR_RANGE
    value = hours * min(max(group.factor, low), high)
    step = 0.5 if value < 4 else 1
    rounded = max(0.5, round(value / step) * step)
    return Decimal(str(rounded)) if abs(rounded - hours) >= WORTH_ASKING else None


__all__ = [
    "MIN_GROUP",
    "STARTING",
    "Calibration",
    "Case",
    "Closed",
    "Group",
    "choose",
    "closed",
    "fit",
    "groups",
    "percentile",
    "ratio",
    "similar",
    "suggested_hours",
]
