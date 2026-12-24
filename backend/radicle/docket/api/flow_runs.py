"""Flow runs on tickets (RAD-114, ADR 0055). Radicle records each step; the connected
agent reports progress (start, finish, ask a person) and people decide on human gates.
Radicle never runs an agent (ADR 0052)."""

from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Query

from radicle.docket.api.schemas.flow_runs import (
    AnswerHuman,
    AskHuman,
    DecideStep,
    FinishStep,
    FlowApprovalOut,
    FlowRunDetail,
    FlowRunOut,
    FlowRunRow,
    FlowRunStart,
)
from radicle.docket.services import flow_history, flow_runs
from radicle.platform.api.deps import CurrentPrincipal, Db
from radicle.platform.api.pagination import DEFAULT_LIMIT, Limit, decode_cursor, encode_cursor
from radicle.platform.api.schemas import Page

router = APIRouter(tags=["flow runs"])
RUN = "/tickets/{key}/flow-run"


@router.get("/tickets/{key}/flow-runs", response_model=list[FlowRunOut])
async def list_flow_runs(key: str, principal: CurrentPrincipal, db: Db) -> list[FlowRunOut]:
    """The ticket's flow runs with their steps, newest first."""
    return [FlowRunOut.build(v) for v in await flow_runs.list_runs(db, principal.user, key)]


@router.post("/tickets/{key}/flow-runs", response_model=FlowRunOut, status_code=201)
async def start_flow_run(
    key: str, body: FlowRunStart, principal: CurrentPrincipal, db: Db
) -> FlowRunOut:
    """Run a flow's published version on the ticket; its first stage goes to its agent.
    `changes` picks another agent or skills in some stages, for this ticket only."""
    changes = {stage: change.patch() for stage, change in body.changes.items()}
    return FlowRunOut.build(await flow_runs.start_run(db, principal.user, key, body.flow, changes))


@router.get("/flow-runs", response_model=Page[FlowRunRow])
async def list_runs(
    principal: CurrentPrincipal,
    db: Db,
    project: Annotated[str | None, Query(description="Project key; leave out for all")] = None,
    flow: Annotated[str | None, Query(description="Slug of a flow; leave out for all")] = None,
    active: Annotated[bool, Query(description="Only the ones that have not ended")] = False,
    cursor: str | None = None,
    limit: Limit = DEFAULT_LIMIT,
) -> Page[FlowRunRow]:
    """The runs of the flows, newest first: what started each, how far it is, and the time
    and tokens it has taken."""
    rows = await flow_history.runs(
        db,
        principal.user,
        project=project,
        flow=flow,
        active=active,
        before=decode_cursor(cursor),
        limit=limit + 1,
    )
    more, rows = len(rows) > limit, rows[:limit]
    last = rows[-1].view.run if more else None
    return Page(
        items=[FlowRunRow.build(r) for r in rows],
        next_cursor=encode_cursor(last.created_at, last.id) if last else None,
    )


@router.get("/flow-runs/{run_id}", response_model=FlowRunDetail)
async def get_flow_run(run_id: UUID, principal: CurrentPrincipal, db: Db) -> FlowRunDetail:
    """One run with its steps and the flow it follows, to draw it."""
    view, title = await flow_runs.get_run(db, principal.user, run_id)
    return FlowRunDetail.detail(view, title)


@router.post(f"{RUN}/start-step", response_model=FlowRunOut)
async def start_flow_step(key: str, principal: CurrentPrincipal, db: Db) -> FlowRunOut:
    """The agent starts the current stage. Agents take their own or unassigned stages."""
    return FlowRunOut.build(await flow_runs.start_step(db, principal.user, key))


@router.post(f"{RUN}/finish-step", response_model=FlowRunOut)
async def finish_flow_step(
    key: str, body: FinishStep, principal: CurrentPrincipal, db: Db
) -> FlowRunOut:
    """Deliver the current stage; its gate decides whether the next one opens now."""
    view = await flow_runs.finish_step(
        db,
        principal.user,
        key,
        outcome=body.outcome,
        summary=body.summary,
        tokens=body.tokens,
    )
    return FlowRunOut.build(view)


@router.post(f"{RUN}/ask", response_model=FlowRunOut)
async def ask_human(key: str, body: AskHuman, principal: CurrentPrincipal, db: Db) -> FlowRunOut:
    """The agent asks a person; the stage waits in To approve for the answer."""
    return FlowRunOut.build(await flow_runs.ask_human(db, principal.user, key, body.question))


@router.post(f"{RUN}/answer", response_model=FlowRunOut)
async def answer_human(
    key: str, body: AnswerHuman, principal: CurrentPrincipal, db: Db
) -> FlowRunOut:
    """A person answers the agent's question and the stage goes on."""
    return FlowRunOut.build(await flow_runs.answer(db, principal.user, key, body.answer))


@router.post(f"{RUN}/decide", response_model=FlowRunOut)
async def decide_flow_step(
    key: str, body: DecideStep, principal: CurrentPrincipal, db: Db
) -> FlowRunOut:
    """Pass a delivered stage through its gate or send it back."""
    view = await flow_runs.decide(
        db,
        principal.user,
        key,
        approve=body.approve,
        note=body.note,
        in_app=principal.via == "session",
    )
    return FlowRunOut.build(view)


@router.post(f"{RUN}/cancel", response_model=FlowRunOut)
async def cancel_flow_run(key: str, principal: CurrentPrincipal, db: Db) -> FlowRunOut:
    return FlowRunOut.build(await flow_runs.cancel(db, principal.user, key))


@router.get("/flow-approvals", response_model=list[FlowApprovalOut])
async def list_flow_approvals(principal: CurrentPrincipal, db: Db) -> list[FlowApprovalOut]:
    """Flow stages that wait for you, newest first: reviews, approvals and questions."""
    waiting = await flow_runs.waiting_for(db, principal.user, in_app=principal.via == "session")
    return [FlowApprovalOut.build(w) for w in waiting]
