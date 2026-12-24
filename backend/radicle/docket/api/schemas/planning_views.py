import uuid
from datetime import date, datetime
from typing import Literal

from pydantic import Field

from radicle.docket.api.schemas.planning_table import Column, PersonOut, PlanRowOut, State
from radicle.platform.api.schemas import Input, Output


class PlanShareOut(Output):
    kind: Literal["user", "group"]
    name: str = Field(description="A handle or a group name")
    label: str = Field(description="How to show it")
    can_edit: bool


class PlanLinkOut(Output):
    url: str = Field(description="Opens without an account until it is revoked")
    left_out: list[str] = Field(
        description="Keys of the view's projects it doesn't show: you don't administer them"
    )
    created_at: datetime


class PlanViewSummary(Output):
    id: uuid.UUID
    name: str
    owner: PersonOut
    mine: bool
    can_edit: bool
    shared_with: list[PlanShareOut]
    updated_at: datetime


class PlanViewsOut(Output):
    items: list[PlanViewSummary]


class PlanViewOut(PlanViewSummary):
    projects: list[str] = Field(description="Its project keys, in order; only ones you can see")
    columns: list[Column]
    states: list[State] = Field(description="Only rows in these states; empty for all")
    rows: list[PlanRowOut] = Field(description="Only of projects you can see")
    public_link: PlanLinkOut | None = Field(description="Only its owner sees it")


class PlanRowIn(Input):
    """Leave a field out to keep it; null goes back to the calculated date, or to no lead."""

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
    """Leave a field out to keep it. `rows` changes only the projects and fields it has."""

    name: str | None = Field(default=None, min_length=1, max_length=120)  # type: ignore[assignment]
