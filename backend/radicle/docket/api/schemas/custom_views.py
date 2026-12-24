import uuid
from datetime import datetime
from typing import Any, Literal

from pydantic import Field

from radicle.docket.api.schemas.planning_table import PersonOut
from radicle.platform.api.schemas import Input, Output

ViewRange = Literal["week", "month"]
BLOCKS = (
    "Blocks of the UI kit. The ones with figures say what to ask for (metrics, by, query), "
    "never the numbers; GET /view-specs has the schema of each one"
)


class CustomViewShareOut(Output):
    kind: Literal["user", "project"]
    name: str = Field(description="A handle or a project key")
    label: str = Field(description="How to show it")


class CustomViewSummary(Output):
    id: uuid.UUID
    title: str
    description: str
    owner: PersonOut
    mine: bool = Field(description="Only its owner changes, shares or deletes it")
    range: ViewRange
    block_types: list[str] = Field(description="Its blocks in order, e.g. tiles, bars, list")
    shared_with: list[CustomViewShareOut] = Field(description="Only its owner sees the list")
    updated_at: datetime


class CustomViewsOut(Output):
    items: list[CustomViewSummary]


class ComposedViewOut(Output):
    title: str
    description: str
    range: ViewRange
    subtitle: str = Field(description="The days it covers, in the language you asked for")
    query: str | None = Field(description="RQL for every block")
    spec: list[dict[str, Any]] = Field(description="What each block asks for, as it is saved")
    blocks: list[dict[str, Any]] = Field(
        description="As the UI kit draws them, with your data: one per block of `spec`, without "
        "the ones that only show in the other range"
    )


class CustomViewOut(ComposedViewOut):
    view: CustomViewSummary


class ComposeIn(Input):
    title: str = Field(max_length=200)
    blocks: list[Any] = Field(description=BLOCKS)
    range: ViewRange = "week"
    query: str | None = Field(default=None, description="RQL for every block: project = RAD")
    description: str = ""


class CustomViewPatch(Input):
    """Only what changes."""

    title: str | None = None
    blocks: list[Any] | None = Field(default=None, description=BLOCKS)
    range: ViewRange | None = None
    query: str | None = Field(default=None, description="null: every ticket you can see")
    description: str | None = None


class CustomViewSharesIn(Input):
    """Everyone who may open it: whoever isn't here stops seeing it."""

    people: list[str] = Field(default_factory=list, description="Handles")
    projects: list[str] = Field(default_factory=list, description="Project keys")


class ViewSpecOut(Output):
    id: str
    description: str
    schema_: dict[str, Any] = Field(alias="schema", description="JSON Schema of what it takes")


class ViewSpecsOut(Output):
    items: list[ViewSpecOut]
