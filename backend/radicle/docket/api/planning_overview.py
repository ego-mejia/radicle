from fastapi import APIRouter, Query

from radicle.docket.api.schemas.planning import (
    PlanningMilestone,
    PlanningOut,
    PlanningProject,
    PlanningSprint,
)
from radicle.docket.db.models import ProjectColor
from radicle.docket.services import periods, planning_overview
from radicle.platform.api.deps import AppSettings, CurrentPrincipal, Db

router = APIRouter(tags=["planning"])


@router.get("/planning", response_model=PlanningOut)
async def get_planning(
    principal: CurrentPrincipal,
    db: Db,
    settings: AppSettings,
    projects: str | None = Query(
        default=None,
        description="Comma-separated project keys, like RAD,VG. Leave it out for all yours.",
    ),
) -> PlanningOut:
    """Milestones and open sprints of several projects, for the Planning page. Projects you
    cannot see never show, even when asked for by key."""
    keys = planning_overview.parse_keys(projects)
    data = await planning_overview.overview(
        db, principal.user, keys, today=periods.today(settings.timezone)
    )
    return PlanningOut(
        projects=[
            PlanningProject(key=p.key, name=p.name, color=ProjectColor(p.color))
            for p in data.projects
        ],
        milestones=[
            PlanningMilestone(
                project_key=r.project.key,
                name=r.milestone.name,
                status=r.milestone.status,
                target_date=r.milestone.target_date,
                start_date=r.start_date,
                end_date=r.end_date,
                forecast_date=r.progress.forecast_date,
                state=r.progress.state,
                tickets=r.progress.tickets,
                done=r.progress.done,
                percent_by_count=r.progress.percent_by_count,
                percent_by_hours=r.progress.percent_by_hours,
            )
            for r in data.milestones
        ],
        sprints=[
            PlanningSprint(
                id=str(r.sprint.id),
                project_key=r.project.key,
                board_id=str(r.board.id),
                board_name=r.board.name,
                name=r.sprint.name,
                goal=r.sprint.goal,
                state=r.sprint.state,
                start_date=r.sprint.start_date,
                end_date=r.sprint.end_date,
                ticket_count=r.stats.tickets,
                done_count=r.stats.done,
                estimate_hours=float(r.stats.estimate_hours),
                remaining_hours=float(r.stats.remaining_hours),
            )
            for r in data.sprints
        ],
    )
