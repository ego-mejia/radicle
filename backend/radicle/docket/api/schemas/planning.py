from datetime import date

from pydantic import Field

from radicle.docket.db.models import MilestoneStatus, ProjectColor, SprintState
from radicle.platform.api.schemas import Output


class PlanningProject(Output):
    key: str
    name: str
    color: ProjectColor


class PlanningMilestone(Output):
    project_key: str
    name: str
    status: MilestoneStatus
    target_date: date | None
    start_date: date = Field(
        description="First start or due date among its tickets you can see; the day it was "
        "created when none has dates"
    )
    end_date: date | None = Field(
        description="Target date, else the forecast, else the last date among its tickets"
    )
    forecast_date: date | None
    state: str = Field(description="on_track, at_risk, no_forecast or done")
    tickets: int
    done: int
    percent_by_count: float
    percent_by_hours: float


class PlanningSprint(Output):
    id: str
    project_key: str
    board_id: str
    board_name: str
    name: str
    goal: str | None
    state: SprintState = Field(description="active or future")
    start_date: date | None
    end_date: date | None
    ticket_count: int = Field(description="Tickets you can see")
    done_count: int
    estimate_hours: float
    remaining_hours: float


class PlanningOut(Output):
    projects: list[PlanningProject] = Field(
        description="The projects shown: the ones you asked for that you can see, or all yours"
    )
    milestones: list[PlanningMilestone] = Field(
        description="By project, open before closed, soonest target first"
    )
    sprints: list[PlanningSprint] = Field(description="Active first, then future by start date")
