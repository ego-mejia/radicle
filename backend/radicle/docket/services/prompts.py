"""Versions of an agent's prompt: proposed, then approved or rejected by a person (ADR 0049)."""

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from radicle.docket.db.models import PromptStatus, PromptVersion, User, UserKind, utcnow
from radicle.platform.errors import Conflict, Forbidden, NotFound, ValidationFailed

MAX_BODY = 50_000


async def list_versions(db: AsyncSession, agent: User) -> list[PromptVersion]:
    """Newest first."""
    rows = await db.scalars(
        select(PromptVersion)
        .where(PromptVersion.agent_id == agent.id)
        .order_by(PromptVersion.number.desc())
    )
    return list(rows)


def in_use(versions: list[PromptVersion]) -> PromptVersion | None:
    """The newest approved version of a newest-first list."""
    return next((v for v in versions if v.status is PromptStatus.approved), None)


async def get_version(db: AsyncSession, agent: User, number: int) -> PromptVersion:
    version = await db.scalar(
        select(PromptVersion).where(
            PromptVersion.agent_id == agent.id, PromptVersion.number == number
        )
    )
    if version is None:
        raise NotFound(
            f"@{agent.handle}'s prompt has no v{number}. List them with GET "
            f"/api/v1/agents/{agent.handle}/prompt-versions.",
            code="prompt_version_not_found",
        )
    return version


def may_propose(agent: User, by: User) -> None:
    """Anyone signed in proposes a version; an agent, only for its own prompt."""
    if by.kind is UserKind.agent and by.id != agent.id:
        raise Forbidden(
            "An agent may propose only its own prompt. Ask Radi or a person for this one.",
            code="not_your_prompt",
        )


def _body(body: str) -> str:
    body = body.strip()
    if not body or len(body) > MAX_BODY:
        raise ValidationFailed(
            f"Write the prompt: between 1 and {MAX_BODY} characters.",
            code="invalid_prompt",
            errors=[{"field": "body", "message": f"1 to {MAX_BODY} characters"}],
        )
    return body


async def propose(
    db: AsyncSession, agent: User, by: User, *, body: str, note: str = ""
) -> PromptVersion:
    """A new version waiting for a person's decision. An agent may propose only its own."""
    may_propose(agent, by)
    body = _body(body)
    last = await db.scalar(
        select(func.max(PromptVersion.number)).where(PromptVersion.agent_id == agent.id)
    )
    version = PromptVersion(
        agent_id=agent.id,
        number=(last or 0) + 1,
        body=body,
        note=note.strip()[:200],
        status=PromptStatus.proposed,
        proposed_by_id=by.id,
    )
    db.add(version)
    await db.flush()
    await db.refresh(version, ["proposed_by", "decided_by"])
    return version


async def revise(
    db: AsyncSession, version: PromptVersion, by: User, *, body: str, note: str
) -> PromptVersion:
    """New text for a version that still waits (the .radicle import, ADR 0054)."""
    if version.status is not PromptStatus.proposed:
        raise Conflict(
            f"v{version.number} is already {version.status.value}. Propose a new version instead.",
            code="prompt_already_decided",
        )
    version.body = _body(body)
    version.note = note.strip()[:200]
    version.proposed_by_id = by.id
    await db.flush()
    await db.refresh(version, ["proposed_by"])
    return version


async def decide(
    db: AsyncSession, version: PromptVersion, by: User, *, approve: bool
) -> PromptVersion:
    """Approve or reject a proposed version. Only a person who administers the instance."""
    if by.kind is not UserKind.human or not by.is_instance_admin:
        raise Forbidden(
            "Only a person who administers the instance approves or rejects a prompt.",
            code="prompt_decision_forbidden",
        )
    if version.status is not PromptStatus.proposed:
        raise Conflict(
            f"v{version.number} is already {version.status.value}. Propose a new version instead.",
            code="prompt_already_decided",
        )
    version.status = PromptStatus.approved if approve else PromptStatus.rejected
    version.decided_by_id = by.id
    version.decided_at = utcnow()
    await db.flush()
    await db.refresh(version, ["decided_by"])
    return version
