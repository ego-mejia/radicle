"""The UI block kit (RAD-177): the blocks Docs pages and the MCP views in the chat are made
of. An agent never sends HTML or code, only data that passes the schema of a block; the
frontend draws every block with the same components. A new block joins the kit with a PR
and its tests."""

from __future__ import annotations

from dataclasses import dataclass
from typing import Annotated, Any, Literal

from pydantic import BaseModel, ConfigDict, Field, TypeAdapter, ValidationError, model_validator

from radicle.platform.errors import ValidationFailed
from radicle.platform.services import view_block_examples

Lang = Literal["en", "es"]
Number = int | float
Text = Annotated[str, Field(min_length=1, max_length=200)]
Title = Annotated[str | None, Field(max_length=120)]
MAX_TREE_DEPTH = 4


class _Data(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)


class Tile(_Data):
    label: Annotated[str, Field(min_length=1, max_length=40)]
    value: Number | Text
    delta: Annotated[str | None, Field(description="Change against the previous period")] = None
    hint: str | None = None
    tone: Literal["neutral", "good", "bad"] = "neutral"


class Tiles(_Data):
    type: Literal["tiles"]
    title: Title = None
    items: Annotated[list[Tile], Field(min_length=1, max_length=4)]


class Series(_Data):
    name: Text
    values: list[Number]


class _Chart(_Data):
    title: Title = None
    x: Annotated[list[str], Field(min_length=1, max_length=60, description="Axis labels")]
    series: Annotated[list[Series], Field(min_length=1, max_length=6)]
    goal: Number | None = None

    @model_validator(mode="after")
    def _same_length(self) -> _Chart:
        for s in self.series:
            if len(s.values) != len(self.x):
                raise ValueError(
                    f"series '{s.name}' has {len(s.values)} values for {len(self.x)} labels"
                )
        return self


class Bars(_Chart):
    type: Literal["bars"]
    stacked: bool = False


class Line(_Chart):
    type: Literal["line"]


class BarItem(_Data):
    label: Text
    value: Number
    most: Annotated[
        Number | None, Field(description="The most it could reach: a thin line up to there")
    ] = None
    note: str | None = None


class Barlist(_Data):
    type: Literal["barlist"]
    title: Title = None
    items: Annotated[list[BarItem], Field(min_length=1, max_length=60)]
    unit: str | None = None


class Column(_Data):
    key: Annotated[str, Field(pattern=r"^[a-z][a-z0-9_]*$")]
    label: Text
    align: Literal["left", "right"] = "left"


class Table(_Data):
    type: Literal["table"]
    title: Title = None
    columns: Annotated[list[Column], Field(min_length=1, max_length=8)]
    rows: Annotated[list[dict[str, Number | str | None]], Field(max_length=100)]
    sort: str | None = Field(default=None, description="Column key to sort by at first")

    @model_validator(mode="after")
    def _known_keys(self) -> Table:
        keys = {c.key for c in self.columns}
        for i, row in enumerate(self.rows):
            extra = sorted(set(row) - keys)
            if extra:
                raise ValueError(f"row {i + 1} has keys that are not columns: {', '.join(extra)}")
        if self.sort is not None and self.sort not in keys:
            raise ValueError(
                f"sort '{self.sort}' is not a column; columns: {', '.join(sorted(keys))}"
            )
        return self


class TicketRow(_Data):
    key: Annotated[str, Field(pattern=r"^[A-Z][A-Z0-9]*-\d+$")]
    title: Text
    status: str | None = None
    assignee: str | None = None
    due: str | None = None
    note: str | None = None


class TicketList(_Data):
    type: Literal["list"]
    title: Title = None
    tickets: Annotated[list[TicketRow], Field(max_length=50)]
    empty: str | None = Field(default=None, description="Shown when there are no tickets")


class Milestone(_Data):
    date: str | None = None
    title: Text
    text: str | None = None
    status: Literal["done", "in_progress", "planned"] | None = None


class Timeline(_Data):
    type: Literal["timeline"]
    title: Title = None
    items: Annotated[list[Milestone], Field(min_length=1, max_length=30)]


class Step(_Data):
    label: Text
    status: Literal["done", "current", "next", "blocked"]
    detail: str | None = None


class Stepper(_Data):
    type: Literal["stepper"]
    title: Title = None
    steps: Annotated[list[Step], Field(min_length=1, max_length=12)]


class TreeNode(_Data):
    label: Text
    key: str | None = None
    status: str | None = None
    children: Annotated[list[TreeNode], Field(max_length=20)] = []


class Tree(_Data):
    type: Literal["tree"]
    title: Title = None
    root: TreeNode

    @model_validator(mode="after")
    def _shallow(self) -> Tree:
        def depth(n: TreeNode) -> int:
            return 1 + max((depth(c) for c in n.children), default=0)

        if depth(self.root) > MAX_TREE_DEPTH:
            raise ValueError(f"the tree is deeper than {MAX_TREE_DEPTH} levels")
        return self


class DiffSide(_Data):
    label: Text
    text: Annotated[str, Field(max_length=4000)]


class Diff(_Data):
    type: Literal["diff"]
    title: Title = None
    before: DiffSide
    after: DiffSide


class PipelineStep(_Data):
    label: Text
    detail: str | None = None


class Pipeline(_Data):
    type: Literal["pipeline"]
    title: Title = None
    input: Text
    steps: Annotated[list[PipelineStep], Field(min_length=1, max_length=8)]
    output: Text


class Note(_Data):
    type: Literal["note"]
    tone: Literal["info", "ok", "warn"] = "info"
    text: Annotated[str, Field(min_length=1, max_length=600)]


class WaveCard(_Data):
    key: Annotated[str, Field(pattern=r"^[A-Z][A-Z0-9]*-\d+$")]
    title: Text
    state: Literal["todo", "in_progress", "done"] = "todo"
    size: Annotated[
        Number | None, Field(ge=0, description="Drawn as a bar against the largest")
    ] = None
    size_label: Annotated[str | None, Field(max_length=40, description="e.g. 8 h")] = None
    warning: Annotated[str | None, Field(description="Why it does not fit in this wave")] = None


class WaveColumn(_Data):
    label: Annotated[str, Field(min_length=1, max_length=60)]
    detail: Annotated[str | None, Field(max_length=120, description="How long it takes")] = None
    current: Annotated[bool, Field(description="The wave being worked on")] = False
    tickets: Annotated[list[WaveCard], Field(min_length=1, max_length=60)]


class Waves(_Data):
    type: Literal["waves"]
    title: Title = None
    waves: Annotated[list[WaveColumn], Field(min_length=1, max_length=20)]


TicketKey = Annotated[str, Field(pattern=r"^[A-Z][A-Z0-9]*-\d+$")]
Lines = Annotated[int, Field(ge=0)]


class BranchPart(_Data):
    """One deliverable of a ticket: its branch, or its pull request."""

    branch: Text
    base: Annotated[Text, Field(description="The branch it comes from")]
    title: Text
    state: Literal["merged", "ready", "working"]
    stage: Literal["plan", "dev", "review", "tests", "ready"] | None = None
    active: Annotated[bool, Field(description="Someone is on it now")] = False
    pull: Annotated[int | None, Field(description="Number of its pull request")] = None
    ahead: Lines | None = None
    behind: Lines | None = None
    checks: Literal["passing", "running", "failing"] | None = None
    url: str | None = None


class BranchRow(_Data):
    key: TicketKey | None = None
    title: Text
    state: Literal["merged", "ready", "working"]
    stage: Literal["plan", "dev", "review", "tests", "ready"] | None = None
    added: Annotated[Lines, Field(description="Lines")] = 0
    removed: Annotated[Lines, Field(description="Lines")] = 0
    parts: Annotated[list[BranchPart], Field(min_length=1, max_length=40)]


class BranchBase(_Data):
    branch: Annotated[Text, Field(description="What the rows go into, like a wave's branch")]
    detail: Annotated[str | None, Field(max_length=200)] = None
    merged: Annotated[bool, Field(description="All of it is in the main branch")] = False
    done: Lines | None = None
    total: Annotated[Lines | None, Field(description="Tickets; `done` of them are in")] = None
    rows: Annotated[list[BranchRow], Field(max_length=60)]
    waiting: Annotated[
        list[TicketKey], Field(max_length=60, description="Tickets without a branch yet")
    ] = []


class Branches(_Data):
    type: Literal["branches"]
    title: Title = None
    trunk: Annotated[Text, Field(description="The main branch")]
    bases: Annotated[list[BranchBase], Field(min_length=1, max_length=12)]


class VisualCard(_Data):
    id: Text
    title: Text
    description: Annotated[str | None, Field(max_length=1000)] = None
    kind: Literal["diagram", "image", "chart", "interactive"]
    tags: Annotated[list[str], Field(max_length=10)] = []
    page: Annotated[str | None, Field(description="Title of the Docs page it is in")] = None
    url: str | None = None
    similarity: Annotated[
        Number | None, Field(ge=-1, le=1, description="How close it is to the question")
    ] = None


class Visuals(_Data):
    type: Literal["visuals"]
    title: Title = None
    items: Annotated[
        list[VisualCard], Field(min_length=1, max_length=12, description="From search_visuals")
    ]


class Confirm(_Data):
    type: Literal["confirm"]
    ask: Annotated[str, Field(min_length=1, max_length=400)]
    action: Annotated[str, Field(pattern=r"^[a-z][a-z0-9_]*$", description="MCP tool to call")]
    arguments: dict[str, Any] = {}
    yes: str | None = None
    no: str | None = None


Leaf = Annotated[
    Tiles
    | Bars
    | Line
    | Barlist
    | Table
    | TicketList
    | Timeline
    | Stepper
    | Tree
    | Diff
    | Pipeline
    | Waves
    | Branches
    | Visuals
    | Note
    | Confirm,
    Field(discriminator="type"),
]


class Tab(_Data):
    label: Annotated[str, Field(min_length=1, max_length=30)]
    blocks: Annotated[list[Leaf], Field(min_length=1, max_length=8)]


class Tabs(_Data):
    type: Literal["tabs"]
    tabs: Annotated[list[Tab], Field(min_length=1, max_length=6)]


Block = Annotated[Leaf | Tabs, Field(discriminator="type")]

Group = Literal["numbers", "charts", "lists", "flows", "actions"]
GROUPS: tuple[Group, ...] = ("numbers", "charts", "lists", "flows", "actions")


@dataclass(frozen=True)
class Spec:
    id: str
    group: Group
    description: str
    model: type[BaseModel]


SPECS: tuple[Spec, ...] = (
    Spec(
        id="tiles",
        group="numbers",
        model=Tiles,
        description="Up to 4 figures, each with its change",
    ),
    Spec(
        id="bars",
        group="charts",
        model=Bars,
        description="Values per label, stacked when several series",
    ),
    Spec(
        id="line",
        group="charts",
        model=Line,
        description="A trend over time, with an optional goal",
    ),
    Spec(id="barlist", group="charts", model=Barlist, description="A ranking with horizontal bars"),
    Spec(id="table", group="lists", model=Table, description="Rows and columns that sort on click"),
    Spec(
        id="list",
        group="lists",
        model=TicketList,
        description="Tickets with status, assignee and due",
    ),
    Spec(id="timeline", group="lists", model=Timeline, description="Dated milestones in order"),
    Spec(
        id="visuals",
        group="lists",
        model=Visuals,
        description="Diagrams, images and charts as cards, to pick one",
    ),
    Spec(id="stepper", group="flows", model=Stepper, description="Phases with the one in progress"),
    Spec(
        id="tree", group="flows", model=Tree, description="A parent with its children, a few levels"
    ),
    Spec(id="diff", group="flows", model=Diff, description="The same text before and after"),
    Spec(
        id="pipeline",
        group="flows",
        model=Pipeline,
        description="What goes in, the steps, what comes out",
    ),
    Spec(
        id="waves",
        group="flows",
        model=Waves,
        description="Tickets in waves: what goes at the same time and what waits",
    ),
    Spec(
        id="branches",
        group="flows",
        model=Branches,
        description="Branches of a repo: which one each comes from, how far it is and what is in",
    ),
    Spec(id="note", group="actions", model=Note, description="A short note: info, ok or warning"),
    Spec(id="confirm", group="actions", model=Confirm, description="Ask before an MCP tool runs"),
    Spec(
        id="tabs", group="actions", model=Tabs, description="Other blocks in tabs (no tabs inside)"
    ),
)
IDS: tuple[str, ...] = tuple(s.id for s in SPECS)
_ADAPTER: TypeAdapter[Any] = TypeAdapter(Block)


def catalog(
    group: str | None = None, block: str | None = None, lang: Lang = "en"
) -> list[dict[str, Any]]:
    """The blocks with their JSON Schema and an example, optionally one group or one block."""
    if group is not None and group not in GROUPS:
        raise ValidationFailed(f"Unknown group '{group}'. Groups: {', '.join(GROUPS)}.")
    if block is not None and block not in IDS:
        raise ValidationFailed(f"Unknown block '{block}'. Blocks: {', '.join(IDS)}.")
    examples = view_block_examples.examples(lang)
    return [
        {
            "id": s.id,
            "group": s.group,
            "description": s.description,
            "schema": s.model.model_json_schema(),
            "example": examples[s.id],
        }
        for s in SPECS
        if (group is None or s.group == group) and (block is None or s.id == block)
    ]


def validate(data: Any) -> dict[str, Any]:
    """A block as the kit draws it, or ValidationFailed with every problem and where it is."""
    try:
        parsed = _ADAPTER.validate_python(data)
    except ValidationError as exc:
        problems = [{"field": _where(e["loc"]), "message": e["msg"]} for e in exc.errors()]
        raise ValidationFailed(
            f"The block does not match the kit ({_count(len(problems))}). "
            "Read list_view_blocks for each block's schema.",
            errors=problems,
        ) from exc
    out: dict[str, Any] = parsed.model_dump(exclude_none=True)
    return out


def _count(n: int) -> str:
    return "1 problem" if n == 1 else f"{n} problems"


def _where(loc: tuple[int | str, ...]) -> str:
    """Where a problem is, without the block's own type tag Pydantic puts first."""
    parts = [str(p) for p in loc]
    if parts and parts[0] in IDS:
        parts = parts[1:]
    return ".".join(parts) or "(block)"
