"""The runs of a project's flows, one after another (RAD-197, ADR 0073): what started each
one, how far it got and what it took."""

import uuid
from dataclasses import dataclass
from datetime import datetime

from sqlalchemy import select, tuple_
from sqlalchemy.ext.asyncio import AsyncSession

from radicle.docket.core.permissions import visible_tickets_clause
from radicle.docket.db.models import (
    Flow,
    FlowRun,
    FlowRunStatus,
    FlowVersion,
    Project,
    Ticket,
    User,
)
from radicle.docket.services import flow_runs
from radicle.docket.services.access import project_access
from radicle.docket.services.flow_runs import RunView


@dataclass(frozen=True)
class RunRow:
    view: RunView
    title: str  # the ticket's


async def runs(
    db: AsyncSession,
    user: User,
    *,
    project: str | None = None,
    flow: str | None = None,
    active: bool = False,
    before: tuple[datetime, str] | None = None,
    limit: int = 50,
) -> list[RunRow]:
    """Newest first, only on tickets this person can see. `active` leaves out the ones that
    ended."""
    query = (
        select(FlowRun, Ticket, Project.key)
        .join(Ticket, Ticket.id == FlowRun.ticket_id)
        .join(Project, Project.id == Ticket.project_id)
        .where(Ticket.deleted_at.is_(None), visible_tickets_clause(user))
        .order_by(FlowRun.created_at.desc(), FlowRun.id.desc())
        .limit(limit)
    )
    if project:
        access = await project_access(db, user, project)
        query = query.where(Ticket.project_id == access.project.id)
    if flow:
        # By its name: a project's copy keeps the runs of the template it comes from.
        versions = select(FlowVersion.id).join(Flow, Flow.id == FlowVersion.flow_id)
        query = query.where(FlowRun.version_id.in_(versions.where(Flow.slug == flow)))
    if active:
        query = query.where(FlowRun.status == FlowRunStatus.active)
    if before:
        at, last = before
        query = query.where(tuple_(FlowRun.created_at, FlowRun.id) < (at, uuid.UUID(last)))
    return [
        RunRow(await flow_runs.view_of(db, f"{key}-{ticket.number}", run), ticket.title)
        for run, ticket, key in (await db.execute(query)).all()
    ]
