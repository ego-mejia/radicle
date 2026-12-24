"""The projects table of Planning (RAD-188): one row per project with its lead, dates,
progress, state and next milestone. Dates come from the project's open milestones unless a
saved view has its own. Only projects the person can see have a row."""

import uuid
from collections.abc import Iterable, Mapping
from dataclasses import dataclass
from datetime import date
from typing import Any, Literal

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from radicle.docket.db.models import MilestoneStatus, Project, User
from radicle.docket.services import planning_overview
from radicle.docket.services import projects as projects_service

State = Literal["on_track", "at_risk", "no_forecast", "done", "no_milestones"]
STATES: tuple[State, ...] = ("on_track", "at_risk", "no_forecast", "done", "no_milestones")
COLUMNS = ("lead", "start", "end", "progress", "state", "next")


@dataclass(frozen=True)
class Row:
    project: Project
    lead: User | None
    start: date | None
    end: date | None
    typed: tuple[str, ...]  # which of start and end someone typed in the view
    tickets: int
    done: int
    percent: float
    state: State
    next_milestone: str | None
    next_date: date | None


def _day(raw: Any) -> date | None:
    return date.fromisoformat(raw) if raw else None


def _state(rows: list[planning_overview.MilestoneRow], end: date | None) -> State:
    """The worst of its open milestones. With an end typed in the view, a forecast past it
    is a risk too."""
    if not rows:
        return "no_milestones"
    still = [r for r in rows if r.milestone.status is MilestoneStatus.open]
    states = {r.progress.state for r in still}
    late = end and any(r.progress.forecast_date and r.progress.forecast_date > end for r in still)
    if late or "at_risk" in states:
        return "at_risk"
    if not states - {"done"}:
        return "done"
    return "on_track" if "on_track" in states else "no_forecast"


async def rows(
    db: AsyncSession,
    user: User,
    projects: Iterable[Project],
    typed: Mapping[str, Mapping[str, Any]],
    *,
    today: date,
) -> list[Row]:
    """A row per project, in the given order. `projects` must be ones the user can see;
    progress counts the tickets they can see. `typed` has the view's own dates and lead by
    project id."""
    shown = list(projects)
    found = await planning_overview.milestones(db, user, {p.id: p for p in shown}, today)
    ids = {uuid.UUID(t["lead"]) for t in typed.values() if t.get("lead")}
    people = {u.id: u for u in await db.scalars(select(User).where(User.id.in_(ids)))}
    out = []
    for p in shown:
        mine = [r for r in found if r.project.id == p.id]
        still = [r for r in mine if r.milestone.status is MilestoneStatus.open]
        own = typed.get(str(p.id), {})
        ends = [r.end_date for r in still if r.end_date]
        start = _day(own.get("start")) or min((r.start_date for r in still), default=None)
        end = _day(own.get("end")) or max(ends, default=None)
        tickets = sum(r.progress.tickets for r in still or mine)
        done = sum(r.progress.done for r in still or mine)
        upcoming = still[0] if still else None
        out.append(
            Row(
                project=p,
                lead=people.get(uuid.UUID(own["lead"])) if own.get("lead") else None,
                start=start,
                end=end,
                typed=tuple(k for k in ("start", "end") if own.get(k)),
                tickets=tickets,
                done=done,
                percent=round(100 * done / tickets, 1) if tickets else 0.0,
                state=_state(mine, _day(own.get("end"))),
                next_milestone=upcoming.milestone.name if upcoming else None,
                next_date=upcoming.end_date if upcoming else None,
            )
        )
    return out


async def preview(
    db: AsyncSession, user: User, keys: list[str] | None, *, today: date
) -> list[Row]:
    """The table before saving it: every project the user can see, or some of them."""
    shown = [s.project for s in await projects_service.list_projects(db, user)]
    if keys is not None:
        shown = [p for p in shown if p.key.upper() in keys]
    return await rows(db, user, shown, {}, today=today)
