from typing import Any

from pydantic import Field

from radicle.docket.api.schemas.tickets import StatusRef, UserRef
from radicle.docket.db.models import FlowRunStatus, FlowStepStatus, TicketType
from radicle.platform.api.schemas import Input, Output


class LoadOut(Output):
    tickets: int
    done: int
    hours: float = Field(description="Estimated hours by hand")
    minutes: int | None = Field(
        description="Likely minutes with agents: a wave lasts as long as its slowest ticket, "
        "a milestone the sum of its waves. null when no ticket has them"
    )
    minutes_max: int | None = Field(description="The most it should take with agents")
    without_minutes: int = Field(description="Tickets with no minutes with agents yet")


class TicketFlowOut(Output):
    run: str
    slug: str
    name: str
    status: FlowRunStatus
    step: str | None = Field(description="The step it is at; null once it ended")
    step_status: FlowStepStatus | None
    done: int = Field(description="Steps done; going back to one undoes the ones after it")
    count: int
    waiting: bool = Field(description="It stopped until a person approves or answers")


class WaveTicketOut(Output):
    key: str
    title: str
    type: TicketType
    status: StatusRef
    assignee: UserRef | None
    hours: float | None
    minutes: int | None
    minutes_max: int | None
    moved: bool = Field(description="Someone moved it to this wave; its links did not")
    blocked_by: list[str] = Field(description="Tickets of the milestone that block it")
    early: list[str] = Field(description="Blockers that are not in an earlier wave")
    flow: TicketFlowOut | None = Field(description="The last run of the flow that solves it")
    version: int = Field(description="Send it when you move the ticket")


class WaveOut(Output):
    wave: int
    current: bool
    load: LoadOut
    tickets: list[WaveTicketOut]


class WaveLinkOut(Output):
    id: str = Field(description="Its link: delete it to take the dependency away")
    source: str = Field(description="The ticket that blocks")
    target: str = Field(description="The ticket that waits")


class MilestoneWavesOut(Output):
    project: str
    milestone: str
    current: int | None = Field(description="The first wave with work left; null when done")
    total: LoadOut
    waves: list[WaveOut]
    links: list[WaveLinkOut] = Field(description="Which ticket blocks which, inside the milestone")
    blocks: list[dict[str, Any]] = Field(description="The same, as blocks of the UI kit")


class PlanTicketIn(Input):
    title: str
    type: TicketType = Field(default=TicketType.task, description="task or bug")
    description_md: str = ""
    area: str | None = Field(default=None, description="Area name; tasks and bugs need one")
    estimate_hours: float | None = None
    agent_minutes: int | None = Field(default=None, description="Likely minutes with agents")
    agent_minutes_max: int | None = None
    tags: list[str] = Field(default_factory=list)
    parallel: bool = Field(
        default=False,
        description="It goes at the same time as the ticket before it; otherwise it waits for it",
    )


class PlanIn(Input):
    tickets: list[PlanTicketIn] = Field(description="In order, up to 50")
    first_wave: int | None = Field(
        default=None,
        description="Where the first ones go when the milestone already has waves; null is 1",
    )


class PlanOut(Output):
    tickets: list[WaveTicketOut]
    waves: dict[str, int] = Field(description="The wave of each new ticket, by key")
