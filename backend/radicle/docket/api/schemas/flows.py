from dataclasses import asdict
from typing import Any, Literal

from pydantic import AwareDatetime, Field

from radicle.docket.api.schemas.flow_runs import StageChange
from radicle.docket.db.models import (
    FlowTrigger,
    FlowVersion,
    FlowVersionStatus,
    Resolution,
    StatusCategory,
)
from radicle.docket.services import flow_triggers
from radicle.docket.services.flow_costs import Basis, Cost
from radicle.docket.services.flow_graph import Gate
from radicle.docket.services.flow_workflow import FlowWorkflow
from radicle.docket.services.flows import FlowView
from radicle.platform.api.schemas import Input, Output, UtcDatetime

DEFINITION = (
    "The flow: start (a stage key), stages (key, name, role or agent, gate automatic|agent|"
    "human, deliverable, budget, max_minutes, skills, position {x, y}, ports {in, out}) and "
    "edges (from, to, port, when, max_loops). Radicle checks it; it never runs it."
)


class FlowVersionOut(Output):
    number: int
    status: FlowVersionStatus
    note: str
    created_by: str | None
    published_by: str | None
    created_at: UtcDatetime
    published_at: UtcDatetime | None

    @classmethod
    def build(cls, v: FlowVersion) -> "FlowVersionOut":
        return cls(
            number=v.number,
            status=v.status,
            note=v.note,
            created_by=v.created_by.handle if v.created_by else None,
            published_by=v.published_by.handle if v.published_by else None,
            created_at=v.created_at,
            published_at=v.published_at,
        )


class FlowVersionDetail(FlowVersionOut):
    definition: dict[str, Any]

    @classmethod
    def build(cls, v: FlowVersion) -> "FlowVersionDetail":
        return cls(**FlowVersionOut.build(v).model_dump(), definition=v.definition)


class FlowOut(Output):
    slug: str
    name: str
    description: str
    ticket_type: str | None = Field(description="The ticket type it is meant for, if any")
    project: str | None = Field(description="Project key; null for a global template")
    scope: Literal["global", "project"]
    based_on: str | None = Field(description="Slug of the global template it overrides")
    published_version: int | None = Field(description="The version tickets follow")
    latest: FlowVersionOut | None
    created_by: str | None
    updated_at: UtcDatetime

    @classmethod
    def build(cls, view: FlowView) -> "FlowOut":
        f = view.flow
        return cls(
            slug=f.slug,
            name=f.name,
            description=f.description,
            ticket_type=f.ticket_type,
            project=f.project.key if f.project else None,
            scope="project" if f.project_id else "global",
            based_on=view.based_on,
            published_version=view.published.number if view.published else None,
            latest=FlowVersionOut.build(view.latest) if view.latest else None,
            created_by=f.created_by.handle if f.created_by else None,
            updated_at=f.updated_at,
        )


class FlowDetail(FlowOut):
    versions: list[FlowVersionOut]
    definition: dict[str, Any] | None = Field(description="The newest version's definition")

    @classmethod
    def build(cls, view: FlowView) -> "FlowDetail":
        return cls(
            **FlowOut.build(view).model_dump(),
            versions=[FlowVersionOut.build(v) for v in view.versions],
            definition=view.latest.definition if view.latest else None,
        )


class FlowCreate(Input):
    slug: str = Field(max_length=60, description="Lowercase with dashes, e.g. ship-a-feature")
    name: str = Field(max_length=120)
    description: str = Field(default="", max_length=1000)
    ticket_type: str | None = Field(default=None, description="task, bug or draft")
    project: str | None = Field(default=None, description="Project key; leave out for a template")
    based_on: str | None = Field(
        default=None, description="A global template's slug to copy into the project"
    )
    definition: dict[str, Any] | None = Field(default=None, description=DEFINITION)
    note: str = Field(default="", max_length=200)


class FlowDraft(Input):
    definition: dict[str, Any] = Field(description=DEFINITION)
    note: str = Field(default="", max_length=200, description="What changes in this version")
    since: AwareDatetime | None = Field(
        default=None,
        description="The flow's updated_at you started from: 409 if someone changed it since",
    )


class FlowCopy(Input):
    name: str = Field(min_length=1, max_length=120)
    to: str | None = Field(
        default=None, description="Project key; leave out to save it as a template for everyone"
    )
    publish: bool = Field(
        default=False, description="Ready for tickets at once. Only a person may, not an agent"
    )


class FlowPromptOut(Output):
    text: str = Field(description="Paste it into Claude, Codex or your agent")


TriggerKind = Literal[
    "manual",
    "schedule",
    "github.push",
    "github.pr_opened",
    "github.pr_closed",
    "github.issue_opened",
]
Every = Literal["day", "weekday", "mon", "tue", "wed", "thu", "fri", "sat", "sun"]


class FlowTriggerIn(Input):
    """What starts the flow in the project: a person (manual), a time, or something that
    happens on GitHub in a connected repo."""

    kind: TriggerKind
    every: Every | None = Field(default=None, description="For schedule; weekday is Mon to Fri")
    at: str | None = Field(
        default=None, pattern=r"^([01]\d|2[0-3]):[0-5]\d$", description="For schedule: 09:00"
    )
    timezone: str | None = Field(
        default=None, max_length=64, description="For schedule: whose clock, America/Mexico_City"
    )
    repo: str | None = Field(
        default=None, max_length=200, description="For GitHub: owner/repo, connected here"
    )
    branch: str | None = Field(
        default=None, max_length=255, description="For github.push; leave out for any branch"
    )
    area: str | None = Field(
        default=None, max_length=200, description="Where the tickets it creates go"
    )

    def wanted(self) -> flow_triggers.NewTrigger:
        return flow_triggers.NewTrigger(**self.model_dump())


class FlowTriggerOut(Output):
    kind: TriggerKind
    every: Every | None = None
    at: str | None = None
    timezone: str | None = None
    repo: str | None = None
    branch: str | None = None
    area: str | None = None
    set_by: str | None = Field(default=None, description="It acts with this person's permissions")
    next_run_at: UtcDatetime | None = None
    last_run_at: UtcDatetime | None = None
    problem: str | None = Field(
        default=None, description="Code of why it didn't start the last time; null when it did"
    )

    @classmethod
    def build(cls, t: FlowTrigger | None) -> "FlowTriggerOut":
        if t is None:
            return cls(kind="manual")
        return cls.model_validate(
            {
                "kind": t.kind,
                **t.config,
                "area": t.area.name if t.area else None,
                "set_by": t.created_by.handle if t.created_by else None,
                "next_run_at": t.next_run_at,
                "last_run_at": t.last_run_at,
                "problem": t.problem,
            }
        )


class FlowRunNow(Input):
    ticket: str | None = Field(default=None, description="A ticket's key; without it, a new one")
    title: str | None = Field(
        default=None, max_length=500, description="For a new ticket: what there is to do"
    )
    area: str | None = Field(default=None, max_length=200, description="For a new ticket")
    changes: dict[str, StageChange] = Field(
        default_factory=dict, description="By stage key: another agent, skills or instructions"
    )


class FlowCostOut(Output):
    """What the next run may take: the likely, and what nine in ten stay under."""

    basis: Basis = Field(
        description="runs: the finished ones; ticket: its own estimate; budget: the limits of "
        "its stages; none: nothing to go by yet"
    )
    runs: int = Field(description="How many earlier runs it comes from")
    minutes: int | None
    minutes_max: int | None
    tokens: int | None
    tokens_max: int | None

    @classmethod
    def build(cls, cost: Cost) -> "FlowCostOut":
        return cls(**asdict(cost))


class FlowStatusOut(Output):
    ref: str
    name: str
    category: StatusCategory
    is_initial: bool
    stage: str | None = Field(description="Key of the stage it stands for")
    gate: Gate | None


class FlowTransitionOut(Output):
    ref: str
    name: str
    from_status: str | None = Field(description="Status ref; null means from any open status")
    to_status: str
    allowed_resolutions: list[Resolution] | None
    max_loops: int | None = Field(description="How many times a ticket may take it")


class FlowWorkflowOut(Output):
    """The flow as the statuses and transitions a ticket moves through."""

    flow: str
    version: int
    statuses: list[FlowStatusOut]
    transitions: list[FlowTransitionOut]

    @classmethod
    def build(cls, slug: str, version: FlowVersion, fw: FlowWorkflow) -> "FlowWorkflowOut":
        return cls(
            flow=slug,
            version=version.number,
            statuses=[
                FlowStatusOut(
                    **s.model_dump(include={"ref", "name", "category", "is_initial"}),
                    stage=fw.stages.get(s.ref),
                    gate=fw.gates.get(s.ref),
                )
                for s in fw.workflow.statuses
            ],
            transitions=[
                FlowTransitionOut(
                    ref=t.ref,
                    name=t.name,
                    from_status=t.from_,
                    to_status=t.to,
                    allowed_resolutions=t.allowed_resolutions,
                    max_loops=fw.loops.get(t.ref),
                )
                for t in fw.workflow.transitions
            ],
        )
