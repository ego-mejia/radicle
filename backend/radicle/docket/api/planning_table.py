"""Planning's projects table (RAD-188): a row per project you can see."""

from datetime import date

from fastapi import APIRouter, Query

from radicle.docket.api.schemas.planning_table import PersonOut, PlanRowOut, PlanTableOut
from radicle.docket.db.models import User
from radicle.docket.services import periods, planning_overview, planning_table
from radicle.platform.api.deps import AppSettings, CurrentPrincipal, Db
from radicle.platform.config import Settings

router = APIRouter(prefix="/planning", tags=["planning"])


def person_out(user: User) -> PersonOut:
    return PersonOut(handle=user.handle, display_name=user.display_name, kind=user.kind)


def row_out(r: planning_table.Row) -> PlanRowOut:
    return PlanRowOut(
        project_key=r.project.key,
        project_name=r.project.name,
        lead=person_out(r.lead) if r.lead else None,
        start=r.start,
        end=r.end,
        typed=list(r.typed),
        tickets=r.tickets,
        done=r.done,
        percent=r.percent,
        state=r.state,
        next_milestone=r.next_milestone,
        next_date=r.next_date,
    )


def today_in(settings: Settings) -> date:
    return periods.today(settings.timezone)


@router.get("/table", response_model=PlanTableOut)
async def get_table(
    principal: CurrentPrincipal,
    db: Db,
    settings: AppSettings,
    projects: str | None = Query(
        default=None, description="Comma-separated project keys, like RAD,VG; default: all yours"
    ),
) -> PlanTableOut:
    """One row per project with its dates, progress, state and next milestone, before saving
    it as a view. Projects you cannot see never show."""
    keys = planning_overview.parse_keys(projects)
    rows = await planning_table.preview(db, principal.user, keys, today=today_in(settings))
    return PlanTableOut(rows=[row_out(r) for r in rows])
