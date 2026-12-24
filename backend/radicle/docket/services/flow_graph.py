"""Flow definitions (RAD-113): parse and check. Pure, no database.

A definition is `{"start": key, "stages": [...], "edges": [...]}`.

- A stage has a key, a name, a role and/or an agent, a gate (automatic, agent or human),
  the deliverable, instructions and skills for whoever does it, a budget, a maximum time,
  and, for the visual editor (RAD-115), a position and its ports.
- An edge goes from a stage's out port to another stage. `when` labels the condition of a
  branch ("tests fail"); `max_loops` limits an edge that goes back to an earlier stage.

Rules: unique keys and names; every edge names real stages and ports and joins two different
stages; a stage with several ways out labels each one, with at most one default; every loop
has a limit; every stage can be reached from the start; and at least one stage ends the flow.
A flow fits in a workflow (flow_workflow.to_workflow), so names and counts follow its limits.
"""

import enum
from collections import defaultdict
from typing import Any

from pydantic import BaseModel, ConfigDict, Field, ValidationError

from radicle.docket.services.template_config import NAME_MAX, STATUSES_MAX, TRANSITIONS_MAX
from radicle.platform.errors import ValidationFailed

KEY = r"^[a-z0-9]+([_-][a-z0-9]+)*$"
# Every flow must fit in a workflow: its stages plus To Do and Done as statuses; its edges
# plus Start, one Complete per final stage, Close and Reopen as transitions.
STAGES_MAX = STATUSES_MAX - 2
EDGES_MAX = TRANSITIONS_MAX - STAGES_MAX - 3
# The statuses a flow adds around its stages when it becomes a workflow.
RESERVED_NAMES = ("to do", "done")


class Gate(enum.StrEnum):
    automatic = "automatic"  # the stage ends when its deliverable exists
    agent = "agent"  # another agent reviews it
    human = "human"  # a person approves it in To approve


class _Model(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True, populate_by_name=True)


class Budget(_Model):
    minutes: int | None = Field(None, ge=1, le=100_000)
    tokens: int | None = Field(None, ge=1, le=100_000_000)


class Position(_Model):
    x: float = Field(0, ge=-100_000, le=100_000)
    y: float = Field(0, ge=-100_000, le=100_000)


class Ports(_Model):
    in_: list[str] = Field(default_factory=lambda: ["in"], alias="in", min_length=1, max_length=8)
    out: list[str] = Field(default_factory=lambda: ["out"], min_length=1, max_length=8)


class Stage(_Model):
    key: str = Field(pattern=KEY, max_length=40)
    name: str = Field(min_length=1, max_length=NAME_MAX)
    role: str | None = Field(None, max_length=60)
    agent: str | None = Field(None, max_length=60, description="Handle of an agent")
    gate: Gate = Gate.automatic
    deliverable: str = Field("", max_length=500)
    instructions: str = Field("", max_length=4000)
    skills: list[str] = Field(default_factory=list, max_length=20)
    budget: Budget = Field(default_factory=Budget)
    max_minutes: int | None = Field(None, ge=1, le=100_000)
    position: Position = Field(default_factory=Position)
    ports: Ports = Field(default_factory=Ports)


class Edge(_Model):
    from_: str = Field(alias="from")
    to: str
    port: str = "out"
    when: str | None = Field(None, max_length=NAME_MAX)
    max_loops: int | None = Field(None, ge=1, le=20)


class Definition(_Model):
    start: str
    stages: list[Stage] = Field(min_length=1, max_length=STAGES_MAX)
    edges: list[Edge] = Field(default_factory=list, max_length=EDGES_MAX)

    def stage(self, key: str) -> Stage:
        return next(s for s in self.stages if s.key == key)

    def ways_out(self) -> dict[str, list[Edge]]:
        out: dict[str, list[Edge]] = defaultdict(list)
        for e in self.edges:
            out[e.from_].append(e)
        return out

    def dump(self) -> dict[str, Any]:
        return self.model_dump(mode="json", by_alias=True)


def _fail(message: str, field: str) -> ValidationFailed:
    return ValidationFailed(
        message, code="invalid_flow", errors=[{"field": field, "message": message}]
    )


def parse(raw: dict[str, Any]) -> Definition:
    """Check the shape and the graph, and return the definition with its defaults filled."""
    try:
        definition = Definition.model_validate(raw)
    except ValidationError as exc:
        errors = [
            {
                "field": ".".join(["definition", *(str(p) for p in e["loc"])]),
                "message": e["msg"],
            }
            for e in exc.errors()
        ]
        first = errors[0]
        raise ValidationFailed(
            f"The flow definition is not valid: {first['field']}: {first['message']}.",
            code="invalid_flow",
            errors=errors,
        ) from None
    check(definition)
    return definition


def check(d: Definition) -> None:
    keys: set[str] = set()
    names: set[str] = set()
    for i, s in enumerate(d.stages):
        field = f"definition.stages.{i}"
        if s.key in keys:
            raise _fail(f"Two stages use the key '{s.key}'; keys must be unique.", f"{field}.key")
        keys.add(s.key)
        name = s.name.casefold()
        if name in names:
            raise _fail(f"Two stages are called '{s.name}'; names must be unique.", f"{field}.name")
        if name in RESERVED_NAMES:
            raise _fail(
                f"'{s.name}' is the name of a status every flow gets; call the stage something "
                "else.",
                f"{field}.name",
            )
        names.add(name)
        if not s.role and not s.agent:
            raise _fail(f"Stage '{s.key}' needs a role or an agent.", f"{field}.role")
    if d.start not in keys:
        raise _fail(f"The start '{d.start}' is not a stage. Use one of: {_list(keys)}.", "start")
    seen: set[tuple[str, str, str, str | None]] = set()
    for i, e in enumerate(d.edges):
        field = f"definition.edges.{i}"
        for end, key in (("from", e.from_), ("to", e.to)):
            if key not in keys:
                raise _fail(f"Edge {i} goes {end} '{key}', which is not a stage.", f"{field}.{end}")
        if e.from_ == e.to:
            raise _fail(
                f"Edge {i} goes from '{e.to}' back to itself. Point it at another stage; a "
                "stage that needs more tries needs a bigger budget.",
                field,
            )
        ports = d.stage(e.from_).ports.out
        if e.port not in ports:
            raise _fail(
                f"Stage '{e.from_}' has no out port '{e.port}'. Its ports: {_list(ports)}.",
                f"{field}.port",
            )
        sig = (e.from_, e.to, e.port, (e.when or "").casefold() or None)
        if sig in seen:
            raise _fail(f"Edge {i} repeats another edge from '{e.from_}' to '{e.to}'.", field)
        seen.add(sig)
    _check_branches(d)
    _check_reach_and_loops(d)


def _check_branches(d: Definition) -> None:
    for key, edges in d.ways_out().items():
        if len(edges) < 2:
            continue
        defaults = [e for e in edges if not e.when]
        if len(defaults) > 1:
            raise _fail(
                f"Stage '{key}' has {len(defaults)} ways out without a condition. Label each "
                "one with `when` (one may stay as the default).",
                "definition.edges",
            )
        labels = [e.when.casefold() for e in edges if e.when]
        if len(labels) != len(set(labels)):
            raise _fail(f"Two ways out of '{key}' share the same condition.", "definition.edges")


def _check_reach_and_loops(d: Definition) -> None:
    ways = d.ways_out()
    reached: set[str] = set()
    on_path: set[str] = set()

    def visit(key: str) -> None:
        reached.add(key)
        on_path.add(key)
        for e in ways.get(key, []):
            if e.to in on_path and e.max_loops is None:
                raise _fail(
                    f"The edge from '{e.from_}' back to '{e.to}' makes a loop. Give it "
                    "max_loops (1 to 20) so it cannot go around forever.",
                    "definition.edges",
                )
            if e.to not in reached:
                visit(e.to)
        on_path.discard(key)

    visit(d.start)
    lost = [s.key for s in d.stages if s.key not in reached]
    if lost:
        raise _fail(
            f"No path from '{d.start}' reaches: {_list(lost)}. Connect them or remove them.",
            "definition.edges",
        )
    if all(ways.get(k) for k in reached):
        raise _fail(
            "The flow never ends: leave at least one stage without a way out; reaching it "
            "finishes the flow.",
            "definition.edges",
        )


def _list(items: Any) -> str:
    return ", ".join(sorted(items)) or "none"
