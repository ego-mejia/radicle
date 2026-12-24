"""What a custom view is made of (RAD-178, ADR 0075): the blocks of the UI kit, but the ones
with figures say what to ask Radicle for instead of carrying the numbers. So a saved view is
always up to date, and each person who opens it gets their own data."""

from __future__ import annotations

from typing import Annotated, Any, Literal

from pydantic import BaseModel, ConfigDict, Field, TypeAdapter, ValidationError

from radicle.platform.errors import ValidationFailed
from radicle.platform.services import view_blocks

Range = Literal["week", "month"]
Period = Literal["day", "week", "month"]
Metric = Literal["closed", "created", "open", "late", "on_time", "hours"]
By = Literal["assignee", "area", "project", "milestone", "type", "priority", "tag"]
MAX_BLOCKS = 20
MAX_QUERY = 1000

Title = Annotated[str | None, Field(max_length=120, description="Leave it out for a fitting one")]
Query = Annotated[
    str | None, Field(max_length=MAX_QUERY, description="RQL: only these tickets, e.g. type = bug")
]


class _Spec(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)


class _Only(_Spec):
    only: Annotated[
        Range | None, Field(description="Show it only in that range, e.g. a note about the week")
    ] = None


class TilesSpec(_Only):
    """Up to 4 figures, each against the period before."""

    type: Literal["tiles"]
    title: Title = None
    metrics: Annotated[list[Metric], Field(min_length=1, max_length=4)]
    compare: Literal["previous", "none"] = "previous"
    query: Query = None


class BarsSpec(_Only):
    """A figure per day (week) or per week (month)."""

    type: Literal["bars"]
    title: Title = None
    metric: Literal["closed", "created", "hours"] = "closed"
    split: Annotated[
        Literal["kind", "area", "project", "type", "priority"] | None,
        Field(description="Stack it; kind is people and agents"),
    ] = None
    goal: float | None = None
    query: Query = None


class LineSpec(_Only):
    """A trend over the last days, weeks or months, whatever the range."""

    type: Literal["line"]
    title: Title = None
    metric: Literal["closed", "created", "hours"] = "closed"
    x: Period = "week"
    last: Annotated[int, Field(ge=2, le=60)] = 12
    goal: float | None = None
    query: Query = None


class BarlistSpec(_Only):
    """A ranking: who or what has more."""

    type: Literal["barlist"]
    title: Title = None
    by: By = "assignee"
    metric: Metric = "closed"
    limit: Annotated[int, Field(ge=1, le=60)] = 10
    query: Query = None


class TableSpec(_Only):
    """A row per person, area or project, with several figures."""

    type: Literal["table"]
    title: Title = None
    rows: By = "assignee"
    columns: Annotated[list[Metric], Field(min_length=1, max_length=6)]
    sort: Metric | None = None
    limit: Annotated[int, Field(ge=1, le=100)] = 30
    query: Query = None


class ListSpec(_Only):
    """The tickets a search finds."""

    type: Literal["list"]
    title: Title = None
    query: Annotated[
        str, Field(min_length=1, max_length=MAX_QUERY, description="RQL; it may have ORDER BY")
    ]
    limit: Annotated[int, Field(ge=1, le=50)] = 10
    empty: Annotated[str | None, Field(max_length=200, description="When there are none")] = None


class WavesSpec(_Only):
    """The waves of a milestone, or how much work each ticket has."""

    type: Literal["waves"]
    title: Title = None
    project: Annotated[str, Field(min_length=1, max_length=10, description="Its key")]
    milestone: Annotated[str, Field(min_length=1, max_length=200, description="Its name")]
    show: Literal["waves", "load"] = "waves"


class BranchesSpec(_Only):
    """The branches of a project's repo: where each comes from and how far it is."""

    type: Literal["branches"]
    title: Title = None
    project: Annotated[str, Field(min_length=1, max_length=10, description="Its key")]
    repo: Annotated[
        str | None, Field(max_length=80, description="Its name in the Context; default: the first")
    ] = None


# These say what someone wrote, so they are the kit's as they are.
class NoteSpec(view_blocks.Note, _Only):
    """A short note you write."""


class TimelineSpec(view_blocks.Timeline, _Only):
    """Dated milestones you write."""


class StepperSpec(view_blocks.Stepper, _Only):
    """Phases you write."""


class TreeSpec(view_blocks.Tree, _Only):
    """A parent with its children, as you write it."""


class DiffSpec(view_blocks.Diff, _Only):
    """A text before and after."""


class PipelineSpec(view_blocks.Pipeline, _Only):
    """What goes in, the steps, what comes out."""


Leaf = Annotated[
    TilesSpec
    | BarsSpec
    | LineSpec
    | BarlistSpec
    | TableSpec
    | ListSpec
    | WavesSpec
    | BranchesSpec
    | NoteSpec
    | TimelineSpec
    | StepperSpec
    | TreeSpec
    | DiffSpec
    | PipelineSpec,
    Field(discriminator="type"),
]


class TabSpec(_Spec):
    label: Annotated[str, Field(min_length=1, max_length=30)]
    blocks: Annotated[list[Leaf], Field(min_length=1, max_length=8)]


class TabsSpec(_Only):
    """Other blocks in tabs."""

    type: Literal["tabs"]
    tabs: Annotated[list[TabSpec], Field(min_length=1, max_length=6)]


Block = Annotated[Leaf | TabsSpec, Field(discriminator="type")]
MODELS: dict[str, type[BaseModel]] = {
    "tiles": TilesSpec,
    "bars": BarsSpec,
    "line": LineSpec,
    "barlist": BarlistSpec,
    "table": TableSpec,
    "list": ListSpec,
    "waves": WavesSpec,
    "branches": BranchesSpec,
    "note": NoteSpec,
    "timeline": TimelineSpec,
    "stepper": StepperSpec,
    "tree": TreeSpec,
    "diff": DiffSpec,
    "pipeline": PipelineSpec,
    "tabs": TabsSpec,
}
_ADAPTER: TypeAdapter[list[Any]] = TypeAdapter(
    Annotated[list[Block], Field(min_length=1, max_length=MAX_BLOCKS)]
)


def catalog() -> list[dict[str, Any]]:
    """What each block takes, for whoever puts a view together."""
    return [
        {"id": k, "description": (m.__doc__ or "").strip(), "schema": m.model_json_schema()}
        for k, m in MODELS.items()
    ]


def parse(raw: Any) -> list[Any]:
    """The blocks of a view, or every problem with where it is and what is valid there."""
    try:
        return _ADAPTER.validate_python(raw)
    except ValidationError as exc:
        found = [_problem(dict(e)) for e in exc.errors()]
    told = " ".join(f"{e['field']}: {e['message'].rstrip('.')}." for e in found[:3])
    more = f" And {len(found) - 3} more." if len(found) > 3 else ""
    raise ValidationFailed(told + more, errors=found)


def dump(blocks: list[Any]) -> list[dict[str, Any]]:
    """As they are saved: only what someone chose, without the defaults."""
    return [
        {"type": b.type} | b.model_dump(exclude_defaults=True, exclude_none=True) for b in blocks
    ]


def leaves(blocks: list[Any]) -> list[Any]:
    """Every block, with the ones inside tabs."""
    return [
        x
        for b in blocks
        for x in ([leaf for t in b.tabs for leaf in t.blocks] if b.type == "tabs" else [b])
    ]


def _problem(e: dict[str, Any]) -> dict[str, str]:
    loc = [str(p) for p in e["loc"]]
    kinds = [p for p in loc if p in MODELS]
    # Pydantic puts the block's own type in the path, after its number.
    path = [p for i, p in enumerate(loc) if not (p in MODELS and i and loc[i - 1].isdigit())]
    message = str(e["msg"])
    if e["type"] == "union_tag_invalid":
        message = f"there is no block '{e['ctx']['tag']}'. Blocks: {', '.join(MODELS)}."
        if e["ctx"]["tag"] == "confirm":
            message = "confirm only works in the chat; leave it out of the view."
    elif e["type"] == "union_tag_not_found":
        message = f"say which block it is in `type`. Blocks: {', '.join(MODELS)}."
    elif e["type"] == "extra_forbidden" and kinds:
        props = [p for p in MODELS[kinds[-1]].model_fields if p != "type"]
        message = f"{kinds[-1]} takes {', '.join(props)}."
        if kinds[-1] in ("tiles", "bars", "line", "barlist", "table", "list"):
            message += " Say what to show, not the numbers: Radicle reads them each time."
    return {"field": ".".join(["blocks", *path]), "message": message}
