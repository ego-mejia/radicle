from datetime import date
from typing import Literal

from pydantic import Field

from radicle.docket.db.models import UserKind
from radicle.platform.api.schemas import Output

Column = Literal["lead", "start", "end", "progress", "state", "next"]
State = Literal["on_track", "at_risk", "no_forecast", "done", "no_milestones"]


class PersonOut(Output):
    handle: str
    display_name: str
    kind: UserKind


class PlanRowOut(Output):
    project_key: str
    project_name: str
    lead: PersonOut | None
    start: date | None = Field(
        description="Typed in the view, else the first start among its open milestones"
    )
    end: date | None = Field(
        description="Typed in the view, else the last end among its open milestones"
    )
    typed: list[Literal["start", "end"]] = Field(description="Which dates someone typed")
    tickets: int = Field(description="Tickets of its open milestones that you can see")
    done: int
    percent: float
    state: State = Field(description="The worst of its open milestones")
    next_milestone: str | None
    next_date: date | None


class PlanTableOut(Output):
    rows: list[PlanRowOut]
