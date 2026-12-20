"""An agent's eval set and the results the user's Claude posts per prompt version (ADR 0049)."""

from uuid import UUID

from fastapi import APIRouter, Response

from gumball_factory.docket.api.schemas.agents import (
    EvalCaseCreate,
    EvalCaseOut,
    EvalRun,
    EvalScore,
)
from gumball_factory.docket.services import agents, prompt_evals, prompts
from gumball_factory.platform.api.deps import CurrentPrincipal, Db, InstanceAdmin
from gumball_factory.platform.services import audit

router = APIRouter(tags=["agents"])


@router.get("/agents/{handle}/eval-cases", response_model=list[EvalCaseOut])
async def list_eval_cases(handle: str, _: CurrentPrincipal, db: Db) -> list[EvalCaseOut]:
    """The agent's eval set, oldest first, with each case's last result per prompt version."""
    agent = await agents.get_agent(db, handle)
    return [EvalCaseOut.build(c) for c in await prompt_evals.list_cases(db, agent.user)]


@router.post("/agents/{handle}/eval-cases", response_model=EvalCaseOut, status_code=201)
async def add_eval_case(
    handle: str, body: EvalCaseCreate, principal: CurrentPrincipal, db: Db
) -> EvalCaseOut:
    """Add a case. Instance admins and the agent itself."""
    agent = await agents.get_agent(db, handle)
    case = await prompt_evals.add_case(
        db, agent.user, principal.user, name=body.name, input=body.input, expected=body.expected
    )
    audit.record(
        db,
        principal.user,
        "agent.eval_case_add",
        target_type="user",
        target_id=agent.user.handle,
        case=case.name,
    )
    return EvalCaseOut.build(case)


@router.delete("/agents/{handle}/eval-cases/{case_id}", status_code=204)
async def delete_eval_case(handle: str, case_id: UUID, admin: InstanceAdmin, db: Db) -> Response:
    """Remove a case and its results. Instance admins only."""
    agent = await agents.get_agent(db, handle)
    case = await prompt_evals.get_case(db, agent.user, case_id)
    name = case.name
    await prompt_evals.delete_case(db, case)
    audit.record(
        db,
        admin,
        "agent.eval_case_delete",
        target_type="user",
        target_id=agent.user.handle,
        case=name,
    )
    return Response(status_code=204)


@router.post("/agents/{handle}/prompt-versions/{number}/eval-results", response_model=EvalScore)
async def post_eval_results(
    handle: str, number: int, body: EvalRun, principal: CurrentPrincipal, db: Db
) -> EvalScore:
    """Keep the results of running the eval set against this version (one per case; a new run
    replaces the earlier one). Instance admins and the agent itself."""
    agent = await agents.get_agent(db, handle)
    version = await prompts.get_version(db, agent.user, number)
    results = [
        prompt_evals.CaseResult(case_id=r.case_id, passed=r.passed, output=r.output)
        for r in body.results
    ]
    passed, total = await prompt_evals.record(db, agent.user, version, principal.user, results)
    audit.record(
        db,
        principal.user,
        "agent.eval_run",
        target_type="user",
        target_id=agent.user.handle,
        version=number,
        passed=passed,
        total=total,
    )
    return EvalScore(version=number, passed=passed, total=total)
