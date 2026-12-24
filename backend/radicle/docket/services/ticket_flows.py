"""How far each ticket got in the flow that solves it, for the map of tickets (RAD-199,
ADR 0074). Only the last run counts: the one going on, or the one that ended."""

import uuid
from collections.abc import Collection, Sequence
from dataclasses import dataclass

from sqlalchemy import select
from sqlalchemy.dialects.postgresql import distinct_on
from sqlalchemy.ext.asyncio import AsyncSession

from radicle.docket.db.models import Flow, FlowRun, FlowRunStatus, FlowStep, FlowStepStatus
from radicle.docket.services import flow_graph

# What a person decides; `review` is another agent's.
_FOR_A_PERSON = (FlowStepStatus.approval, FlowStepStatus.asking)
_UNDONE = (FlowStepStatus.returned, FlowStepStatus.cancelled)


@dataclass(frozen=True)
class TicketFlow:
    run: uuid.UUID
    slug: str
    name: str
    status: FlowRunStatus
    step: str | None  # the name of the step it is at; None once it ended
    step_status: FlowStepStatus | None
    done: int
    count: int

    @property
    def waiting(self) -> bool:
        """It stopped until a person approves or answers."""
        return self.step_status in _FOR_A_PERSON


def done_stages(steps: Sequence[FlowStep]) -> int:
    """How many stages are done. Going back to one undoes what came after it: that work is
    done again."""
    path: list[FlowStep] = []
    for step in steps:
        if step.status in _UNDONE:
            continue
        at = next((i for i, s in enumerate(path) if s.stage == step.stage), len(path))
        path = [*path[:at], step]
    return sum(s.status is FlowStepStatus.done for s in path)


async def latest(db: AsyncSession, tickets: Collection[uuid.UUID]) -> dict[uuid.UUID, TicketFlow]:
    """The last run of each of these tickets; the ones without any are left out."""
    if not tickets:
        return {}
    newest = (
        select(FlowRun.id)
        .where(FlowRun.ticket_id.in_(tickets))
        .order_by(FlowRun.ticket_id, FlowRun.created_at.desc(), FlowRun.id.desc())
        .ext(distinct_on(FlowRun.ticket_id))
    )
    runs = list(await db.scalars(select(FlowRun).where(FlowRun.id.in_(newest))))
    ids = {r.version.flow_id for r in runs}
    flows = {f.id: f for f in await db.scalars(select(Flow).where(Flow.id.in_(ids)))}
    found: dict[uuid.UUID, TicketFlow] = {}
    for run in runs:
        flow = flows[run.version.flow_id]
        definition = flow_graph.parse(run.definition or run.version.definition)
        active = run.status is FlowRunStatus.active and run.stage is not None and run.steps
        found[run.ticket_id] = TicketFlow(
            run=run.id,
            slug=flow.slug,
            name=flow.name,
            status=run.status,
            step=definition.stage(run.stage).name if active and run.stage else None,
            step_status=run.steps[-1].status if active else None,
            done=done_stages(run.steps),
            count=len(definition.stages),
        )
    return found
