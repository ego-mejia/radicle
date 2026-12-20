"""An agent's eval set: the cases, and the last result of each case per prompt version.

The app never runs a model. The user's Claude runs the cases against a version and sends the
results here, so the Prompts lab can compare two versions (ADR 0049)."""

import uuid
from dataclasses import dataclass

from sqlalchemy import delete, func, select
from sqlalchemy.ext.asyncio import AsyncSession

from gumball_factory.docket.db.models import (
    PromptEvalCase,
    PromptEvalResult,
    PromptVersion,
    User,
    utcnow,
)
from gumball_factory.platform.errors import Conflict, Forbidden, NotFound, ValidationFailed

MAX_CASES = 100


@dataclass(frozen=True)
class CaseResult:
    case_id: uuid.UUID
    passed: bool
    output: str


def _may_edit(agent: User, by: User) -> None:
    """Instance admins and the agent itself keep its eval set and post its runs."""
    if not by.is_instance_admin and by.id != agent.id:
        raise Forbidden(
            f"Only an instance admin or @{agent.handle} itself can change @{agent.handle}'s "
            "eval set or post its results.",
            code="not_your_evals",
        )


async def list_cases(db: AsyncSession, agent: User) -> list[PromptEvalCase]:
    rows = await db.scalars(
        select(PromptEvalCase)
        .where(PromptEvalCase.agent_id == agent.id)
        .order_by(PromptEvalCase.created_at, PromptEvalCase.id)
    )
    return list(rows)


async def get_case(db: AsyncSession, agent: User, case_id: uuid.UUID) -> PromptEvalCase:
    case = await db.scalar(
        select(PromptEvalCase).where(
            PromptEvalCase.agent_id == agent.id, PromptEvalCase.id == case_id
        )
    )
    if case is None:
        raise NotFound(
            f"@{agent.handle} has no eval case {case_id}. List them with GET "
            f"/api/v1/agents/{agent.handle}/eval-cases.",
            code="eval_case_not_found",
        )
    return case


async def add_case(
    db: AsyncSession, agent: User, by: User, *, name: str, input: str, expected: str
) -> PromptEvalCase:
    _may_edit(agent, by)
    if not name.strip() or not input.strip():
        raise ValidationFailed(
            "An eval case needs a name and an input: what the agent is asked.",
            code="invalid_eval_case",
        )
    count = await db.scalar(
        select(func.count()).select_from(PromptEvalCase).where(PromptEvalCase.agent_id == agent.id)
    )
    if (count or 0) >= MAX_CASES:
        raise Conflict(
            f"@{agent.handle} already has {MAX_CASES} eval cases. Delete one before adding more.",
            code="too_many_eval_cases",
        )
    case = PromptEvalCase(
        agent_id=agent.id, name=name.strip(), input=input.strip(), expected=expected.strip()
    )
    db.add(case)
    await db.flush()
    await db.refresh(case, ["results"])
    return case


async def delete_case(db: AsyncSession, case: PromptEvalCase) -> None:
    await db.delete(case)
    await db.flush()


async def record(
    db: AsyncSession, agent: User, version: PromptVersion, by: User, results: list[CaseResult]
) -> tuple[int, int]:
    """Keep each case's result for this version, replacing an earlier run. Returns the score
    of the version over the whole eval set: (passed, cases with a result)."""
    _may_edit(agent, by)
    known = {c.id for c in await list_cases(db, agent)}
    unknown = [str(r.case_id) for r in results if r.case_id not in known]
    if unknown or not results:
        raise ValidationFailed(
            "Send one result per case of this agent's eval set; unknown: "
            f"{', '.join(unknown) or 'none sent'}.",
            code="unknown_eval_case",
        )
    ids = [r.case_id for r in results]
    await db.execute(
        delete(PromptEvalResult).where(
            PromptEvalResult.version_id == version.id, PromptEvalResult.case_id.in_(ids)
        )
    )
    now = utcnow()
    for r in results:
        db.add(
            PromptEvalResult(
                case_id=r.case_id,
                version_id=version.id,
                passed=r.passed,
                output=r.output[:20_000],
                ran_at=now,
            )
        )
    await db.flush()
    rows = (
        await db.execute(
            select(func.count(), func.count().filter(PromptEvalResult.passed)).where(
                PromptEvalResult.version_id == version.id
            )
        )
    ).one()
    total, passed = rows
    return int(passed), int(total)
