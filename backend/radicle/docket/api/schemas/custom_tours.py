import uuid
from datetime import datetime
from typing import Any, Literal

from pydantic import Field

from radicle.docket.api.schemas.planning_table import PersonOut
from radicle.docket.db.models import CustomTour, User
from radicle.docket.services import custom_tours
from radicle.platform.api.schemas import Input, Output

STEPS = (
    "In order, up to 12: {target, action, text}. `target` is one of GET /assistant/tour-targets, "
    "`action` is point or click, and `text` is what Radi says there (**bold** works)"
)


class TourTargetOut(Output):
    target: str
    about: str = Field(description="What it is on the screen")
    page: str | None = Field(
        description="Where it lives; {project} is the one the person is in. Null: on every page "
        "or in a dialog"
    )
    can_click: bool = Field(description="False for what saves: a tour only points at it")
    after: str | None = Field(description="It is in a dialog: click this one in a step before")


class TourTargetsOut(Output):
    items: list[TourTargetOut]


class CustomTourStep(Output):
    target: str
    action: Literal["point", "click"]
    page: str | None = Field(description="Route it lives on; {project} is the current one")
    text: str


class CustomTourOut(Output):
    id: uuid.UUID
    title: str
    description: str
    steps: list[CustomTourStep] = Field(description="As Radi plays them")
    owner: PersonOut
    mine: bool
    shared: bool = Field(description="Everyone in this Radicle sees it in Help")
    can_change: bool = Field(description="Its owner; an instance admin too when it is shared")
    updated_at: datetime

    @classmethod
    def build(cls, tour: CustomTour, user: User, owner: PersonOut) -> "CustomTourOut":
        return cls(
            id=tour.id,
            title=tour.title,
            description=tour.description,
            steps=[CustomTourStep(**s.view()) for s in custom_tours.steps_of(tour)],
            owner=owner,
            mine=tour.owner_id == user.id,
            shared=tour.shared,
            can_change=custom_tours.can_change(user, tour),
            updated_at=tour.updated_at,
        )


class CustomToursOut(Output):
    items: list[CustomTourOut]


class CustomTourIn(Input):
    title: str = Field(max_length=200)
    steps: list[Any] = Field(description=STEPS)
    description: str = Field(default="", description="What it teaches, in a line")
    shared: bool | None = Field(
        default=None,
        description="Everyone sees it in Help. By default only you do; an agent's is for everyone",
    )


class CustomTourPatch(Input):
    """Only what changes."""

    title: str | None = None
    steps: list[Any] | None = Field(default=None, description=STEPS)
    description: str | None = None
    shared: bool | None = None
