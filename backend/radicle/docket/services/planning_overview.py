"""Planning across projects (RAD-187): the milestones and open sprints of every project a
person can see, or of the ones they pick. A project they cannot see never shows, not even
when they ask for it by key."""

import uuid
from dataclasses import dataclass
from datetime import date

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from radicle.docket.db.models import (
    Board,
    Milestone,
    MilestoneStatus,
    Project,
    Sprint,
    SprintState,
    Ticket,
    User,
)
from radicle.docket.services import forecast, projects, search, sprints
from radicle.platform.errors import ValidationFailed

MAX_PROJECTS = 50
_SPRINT_ORDER = {SprintState.active: 0, SprintState.future: 1}


@dataclass(frozen=True)
class MilestoneRow:
    project: Project
    milestone: Milestone
    progress: forecast.Progress
    start_date: date
    end_date: date | None


@dataclass(frozen=True)
class SprintRow:
    project: Project
    board: Board
    sprint: Sprint
    stats: sprints.SprintStats


@dataclass(frozen=True)
class Overview:
    projects: list[Project]
    milestones: list[MilestoneRow]
    sprints: list[SprintRow]


def parse_keys(raw: str | None) -> list[str] | None:
    """`RAD,VG` -> ["RAD", "VG"]; None or blank means every project."""
    if raw is None or not raw.strip():
        return None
    keys = list(dict.fromkeys(projects.normalize_key(k) for k in raw.split(",") if k.strip()))
    if len(keys) > MAX_PROJECTS:
        raise ValidationFailed(
            f"Ask for at most {MAX_PROJECTS} projects at once, or leave `projects` out to "
            "see all of yours.",
            errors=[{"field": "projects", "message": "too many"}],
        )
    return keys


async def overview(
    db: AsyncSession, user: User, keys: list[str] | None, *, today: date
) -> Overview:
    """Milestones (open and closed) with progress and the span to draw them, and active and
    future sprints of project boards. `keys` narrows to those projects; keys the user cannot
    see are left out, the same as keys that do not exist."""
    shown = [s.project for s in await projects.list_projects(db, user)]
    if keys is not None:
        wanted = set(keys)
        shown = [p for p in shown if p.key.upper() in wanted]
    by_id = {p.id: p for p in shown}
    return Overview(
        projects=shown,
        milestones=await milestones(db, user, by_id, today),
        sprints=await _sprints(db, user, by_id),
    )


async def milestones(
    db: AsyncSession, user: User, by_id: dict[uuid.UUID, Project], today: date
) -> list[MilestoneRow]:
    """Milestones of those projects with progress and span, open first in each project."""
    if not by_id:
        return []
    rows = list(
        await db.scalars(
            select(Milestone)
            .where(Milestone.project_id.in_(by_id))
            .order_by(Milestone.target_date.asc().nulls_last(), Milestone.position, Milestone.name)
        )
    )
    spans = await _ticket_spans(db, user, [m.id for m in rows])
    out: list[MilestoneRow] = []
    for m in rows:
        progress = await forecast.milestone_progress(db, user, m, today=today)
        first, last = spans.get(m.id, (None, None))
        end = m.target_date or progress.forecast_date or last
        start = first or m.created_at.date()
        if end is not None and start > end:
            start = end
        out.append(MilestoneRow(by_id[m.project_id], m, progress, start, end))
    out.sort(key=lambda r: (r.project.key, r.milestone.status is MilestoneStatus.closed))
    return out


async def _ticket_spans(
    db: AsyncSession, user: User, milestone_ids: list[uuid.UUID]
) -> dict[uuid.UUID, tuple[date | None, date | None]]:
    """First and last date among the milestone's tickets the user can see (restricted
    tickets do not move the bar)."""
    if not milestone_ids:
        return {}
    begin = func.coalesce(Ticket.start_date, Ticket.due_date)
    end = func.coalesce(Ticket.due_date, Ticket.start_date)
    query = (
        search.base_query(user)
        .with_only_columns(Ticket.milestone_id, func.min(begin), func.max(end))
        .where(Ticket.milestone_id.in_(milestone_ids))
        .group_by(Ticket.milestone_id)
    )
    rows = (await db.execute(query)).all()
    return {mid: (first, last) for mid, first, last in rows if mid is not None}


async def _sprints(
    db: AsyncSession, user: User, by_id: dict[uuid.UUID, Project]
) -> list[SprintRow]:
    """Active, then future sprints of each project's boards. Boards over several projects
    are left out: their sprints belong to no single project."""
    if not by_id:
        return []
    found = (
        await db.execute(
            select(Sprint, Board)
            .join(Board, Board.id == Sprint.board_id)
            .where(
                Board.project_id.in_(by_id),
                Sprint.state.in_((SprintState.active, SprintState.future)),
            )
        )
    ).all()
    stats = await sprints.stats(db, user, [s for s, _ in found])
    rows = [
        SprintRow(by_id[b.project_id], b, s, stats[s.id])
        for s, b in found
        if b.project_id is not None
    ]
    rows.sort(
        key=lambda r: (
            _SPRINT_ORDER[r.sprint.state],
            r.sprint.start_date or date.max,
            r.project.key,
            r.board.name,
            r.sprint.position,
            r.sprint.name,
        )
    )
    return rows
