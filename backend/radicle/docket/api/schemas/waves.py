from typing import Any

from pydantic import Field

from radicle.docket.api.schemas.tickets import StatusRef, UserRef
from radicle.docket.db.models import TicketType
from radicle.platform.api.schemas import Output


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
    version: int = Field(description="Send it when you move the ticket")


class WaveOut(Output):
    wave: int
    current: bool
    load: LoadOut
    tickets: list[WaveTicketOut]


class MilestoneWavesOut(Output):
    project: str
    milestone: str
    current: int | None = Field(description="The first wave with work left; null when done")
    total: LoadOut
    waves: list[WaveOut]
    blocks: list[dict[str, Any]] = Field(description="The same, as blocks of the UI kit")
