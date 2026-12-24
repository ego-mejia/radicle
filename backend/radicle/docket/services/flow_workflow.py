"""A flow as a ticket workflow (RAD-113): To Do, one in-progress status per stage, then
Done. Each edge becomes a transition between its stages' statuses. The stage behind each
status, its gate and each transition's loop limit travel alongside for runs (RAD-114).
Radicle only translates the flow; it never runs it (RAD-205)."""

from dataclasses import dataclass

from radicle.docket.db.models import Resolution, StatusCategory, TicketType
from radicle.docket.services.flow_graph import Definition, Gate
from radicle.docket.services.template_config import (
    NAME_MAX,
    StatusConf,
    TransitionConf,
    WorkflowConf,
    check_workflow,
    slug,
)

TO_DO, DONE = "to_do", "done"


@dataclass(frozen=True)
class FlowWorkflow:
    workflow: WorkflowConf
    stages: dict[str, str]  # status ref -> stage key
    gates: dict[str, Gate]  # status ref -> the stage's gate
    loops: dict[str, int]  # transition ref -> max_loops


def _order(d: Definition) -> list[str]:
    """Stage keys breadth first from the start, so the statuses read in the flow's order."""
    ways = d.ways_out()
    order = [d.start]
    for key in order:
        order += [e.to for e in ways.get(key, []) if e.to not in order]
    return list(dict.fromkeys(order))


def _unique(bases: list[str], taken: set[str]) -> list[str]:
    refs: list[str] = []
    for base in bases:
        ref, n = base[:50], 2
        while ref in taken:
            ref, n = f"{base[:50]}_{n}", n + 1
        taken.add(ref)
        refs.append(ref)
    return refs


def to_workflow(d: Definition, ticket_type: TicketType = TicketType.task) -> FlowWorkflow:
    order = _order(d)
    ref = dict(
        zip(order, _unique([k.replace("-", "_") for k in order], {TO_DO, DONE}), strict=True)
    )
    statuses = [
        StatusConf(ref=TO_DO, name="To Do", category=StatusCategory.todo, is_initial=True),
        *(
            StatusConf(ref=ref[k], name=d.stage(k).name, category=StatusCategory.in_progress)
            for k in order
        ),
        StatusConf(ref=DONE, name="Done", category=StatusCategory.done),
    ]
    # name, from, to, allowed resolutions, max_loops
    moves: list[tuple[str, str | None, str, list[Resolution] | None, int | None]] = [
        ("Start", TO_DO, ref[d.start], None, None)
    ]
    ways = d.ways_out()
    for k in order:
        for e in ways.get(k, []):
            name = e.when or f"Go to {d.stage(e.to).name}"
            moves.append((name[:NAME_MAX], ref[k], ref[e.to], None, e.max_loops))
        if not ways.get(k):
            moves.append(("Complete", ref[k], DONE, [Resolution.done], None))
    moves.append(("Close", None, DONE, [Resolution.wont_do, Resolution.duplicate], None))
    moves.append(("Reopen", DONE, TO_DO, None, None))
    refs = _unique([slug(m[0]) for m in moves], set())
    workflow = WorkflowConf(
        statuses=statuses,
        transitions=[
            TransitionConf(ref=r, name=n, from_=f, to=t, allowed_resolutions=res)
            for r, (n, f, t, res, _) in zip(refs, moves, strict=True)
        ],
    )
    check_workflow(workflow, ticket_type, "workflow")
    return FlowWorkflow(
        workflow,
        stages={ref[k]: k for k in order},
        gates={ref[k]: d.stage(k).gate for k in order},
        loops={r: m[4] for r, m in zip(refs, moves, strict=True) if m[4]},
    )
