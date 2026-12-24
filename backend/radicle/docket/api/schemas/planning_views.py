import uuid
from datetime import date, datetime

from pydantic import Field

from radicle.docket.api.schemas.planning_table import Column, PersonOut, PlanRowOut, State
from radicle.platform.api.schemas import Input, Output


class PlanViewSummary(Output):
    id: uuid.UUID
    name: str
    owner: PersonOut
    mine: bool
    can_edit: bool
    updated_at: datetime


class PlanViewsOut(Output):
    items: list[PlanViewSummary]


class PlanViewOut(PlanViewSummary):
    columns: list[Column]
    states: list[State] = Field(description="Only rows in these states; empty for all")
    rows: list[PlanRowOut] = Field(description="Only of projects you can see")


class PlanRowIn(Input):
    start: date | None = None
    end: date | None = None
    lead: str | None = Field(default=None, description="Handle of who leads it")


class PlanViewIn(Input):
    name: str = Field(min_length=1, max_length=120)
    projects: list[str] | None = Field(
        default=None, max_length=200, description="Keys in order; default: all yours today"
    )
    columns: list[Column] | None = None
    states: list[State] | None = None
    rows: dict[str, PlanRowIn] | None = Field(
        default=None, description="Dates and lead by project key, over the calculated ones"
    )


class PlanViewPatch(PlanViewIn):
    """Leave a field out to keep it. `rows` replaces every typed date and lead."""

    name: str | None = Field(default=None, min_length=1, max_length=120)  # type: ignore[assignment]
