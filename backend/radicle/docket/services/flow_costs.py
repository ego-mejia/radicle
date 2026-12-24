"""What a flow takes (RAD-197, ADR 0073): the time its agents worked and the tokens they said
they used, in one run and, from the earlier ones, in the next. Nothing here calls a model."""

import math
from collections.abc import Sequence
from dataclasses import dataclass
from datetime import datetime, timedelta
from statistics import median
from typing import Literal

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from radicle.docket.core.permissions import visible_tickets_clause
from radicle.docket.db.models import Flow, FlowRun, FlowRunStatus, FlowStep, FlowVersion, Ticket
from radicle.docket.services import flow_graph, flows
from radicle.docket.services.access import project_access
from radicle.docket.services.tickets import load_ticket
from radicle.platform.db.models import User

LAST = 30  # how many earlier runs count: a flow changes, and so does who does it

Basis = Literal["runs", "ticket", "budget", "none"]


def worked(step: FlowStep) -> timedelta:
    """From when its agent took it until it delivered, without the time it waited for a
    person's answer."""
    if step.started_at is None or step.finished_at is None:
        return timedelta()
    time = step.finished_at - step.started_at
    for q in step.questions:
        if q.get("answered_at"):
            asked = datetime.fromisoformat(q["asked_at"])
            time -= datetime.fromisoformat(q["answered_at"]) - asked
    return max(time, timedelta())


def minutes(steps: Sequence[FlowStep]) -> int | None:
    """None when it took under a minute: its agent told everything at once at the end, so
    nobody knows how long the work was."""
    total = sum((worked(s) for s in steps), timedelta())
    return round(total / timedelta(minutes=1)) if total >= timedelta(minutes=1) else None


def tokens(steps: Sequence[FlowStep]) -> int | None:
    said = [s.tokens for s in steps if s.tokens is not None]
    return sum(said) if said else None


@dataclass(frozen=True)
class Cost:
    """What the next run may take: the likely, and what nine in ten stay under."""

    basis: Basis
    runs: int = 0  # how many earlier runs it comes from
    minutes: int | None = None
    minutes_max: int | None = None
    tokens: int | None = None
    tokens_max: int | None = None


def _spread(values: list[int]) -> tuple[int | None, int | None]:
    if not values:
        return None, None
    values = sorted(values)
    return round(median(values)), values[math.ceil(len(values) * 0.9) - 1]


async def estimate(
    db: AsyncSession, user: User, slug: str, project: str, ticket: str | None = None
) -> Cost:
    """From the flow's finished runs in the project; without any, from what the ticket is
    expected to take with agents, or from the budgets of its stages."""
    view = await flows.get_flow(db, user, slug, project)
    access = await project_access(db, user, project)
    done = list(
        await db.scalars(
            select(FlowRun)
            .join(Ticket, Ticket.id == FlowRun.ticket_id)
            .join(FlowVersion, FlowVersion.id == FlowRun.version_id)
            .join(Flow, Flow.id == FlowVersion.flow_id)
            .where(
                Flow.slug == view.flow.slug,
                Ticket.project_id == access.project.id,
                FlowRun.status == FlowRunStatus.done,
                visible_tickets_clause(user),
            )
            .order_by(FlowRun.finished_at.desc())
            .limit(LAST)
        )
    )
    times = [m for r in done if (m := minutes(r.steps)) is not None]
    used = [t for r in done if (t := tokens(r.steps)) is not None]
    if times or used:
        (likely, most), (cheap, dear) = _spread(times), _spread(used)
        return Cost("runs", max(len(times), len(used)), likely, most, cheap, dear)
    if ticket:
        _, found = await load_ticket(db, user, ticket)
        if found.agent_minutes:
            return Cost("ticket", 0, found.agent_minutes, found.agent_minutes_max)
    version = view.published or view.latest
    stages = flow_graph.parse(version.definition).stages if version else []
    time = sum(s.budget.minutes or 0 for s in stages) or None
    limit = sum(s.budget.tokens or 0 for s in stages) or None
    if time or limit:
        return Cost("budget", 0, None, time, None, limit)
    return Cost("none")
