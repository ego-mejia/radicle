"""Agents as the Agents screen shows them: profile and standing tasks (ADR 0049)."""

import re
import uuid
from dataclasses import dataclass, replace

from sqlalchemy import Row, Select, func, select
from sqlalchemy.ext.asyncio import AsyncSession

from radicle.docket.db.models import (
    AgentProfile,
    AgentTask,
    PromptStatus,
    PromptVersion,
    User,
    UserKind,
)
from radicle.platform.errors import NotFound, ValidationFailed

_COLOR = re.compile(r"^#[0-9a-fA-F]{6}$")
MAX_TASKS = 30
DEPARTMENT_MAX, ROLE_MAX = 60, 80
# The sprouts an agent's figure can wear (ADR 0050). Leaves is Radi's own.
SPROUTS = ("leaves", "bolt", "pixels", "magnifier", "feather", "fan")
# A role suggests a sprout, the same rules as suggestSprout() in the web app.
_SPROUT_RULES = (
    (re.compile(r"front|\bui\b|\bux\b|pixel|dise[ñn]o|design"), "pixels"),
    (re.compile(r"back|\bapi\b|server|servidor|bolt|datos|data"), "bolt"),
    (re.compile(r"review|revis|\bqa\b|test|prueba|calidad|lupa"), "magnifier"),
    (re.compile(r"\bdocs?\b|document|writ|escrib|redac|content|feather"), "feather"),
    (
        re.compile(r"infra|\bops\b|devops|deploy|despliegue|platform|plataforma|\bsre\b|atlas"),
        "fan",
    ),
)


@dataclass(frozen=True)
class AgentView:
    user: User
    profile: AgentProfile | None
    # The summary the Agents page shows on each card.
    prompt_in_use: int | None = None
    prompts_pending: int = 0
    tasks_enabled: int = 0


@dataclass(frozen=True)
class ProfileChanges:
    department: str | None = None
    role: str | None = None
    # `set_color` says whether to change it; None then clears it.
    set_color: bool = False
    color: str | None = None
    # Same for the sprout: None goes back to the one the role suggests.
    set_sprout: bool = False
    sprout: str | None = None


def suggest_sprout(role: str) -> str:
    """The sprout a role suggests: Backend gets the bolt, Docs the feather; else leaves."""
    text = role.lower()
    return next((kind for rule, kind in _SPROUT_RULES if rule.search(text)), "leaves")


def sprout_of(profile: AgentProfile | None) -> str:
    """The agent's chosen sprout, or the one its role suggests."""
    if profile is None:
        return "leaves"
    return profile.sprout or suggest_sprout(profile.role)


def _agents() -> Select[User, AgentProfile | None, int | None, int, int]:
    """Agents with their profile and summary: prompt in use, prompts waiting, active tasks."""
    prompts = select(PromptVersion.number).where(PromptVersion.agent_id == User.id)
    in_use = (
        prompts.where(PromptVersion.status == PromptStatus.approved)
        .order_by(PromptVersion.number.desc())
        .limit(1)
        .scalar_subquery()
    )
    pending = (
        select(func.count())
        .where(PromptVersion.agent_id == User.id, PromptVersion.status == PromptStatus.proposed)
        .scalar_subquery()
    )
    tasks = (
        select(func.count())
        .where(AgentTask.agent_id == User.id, AgentTask.enabled.is_(True))
        .scalar_subquery()
    )
    return (
        select(User, AgentProfile, in_use, pending, tasks)
        .outerjoin(AgentProfile, AgentProfile.user_id == User.id)
        .where(User.kind == UserKind.agent)
    )


def _view(row: Row[User, AgentProfile | None, int | None, int, int]) -> AgentView:
    user, profile, in_use, pending, tasks = row
    return AgentView(user, profile, in_use, pending or 0, tasks or 0)


async def list_agents(db: AsyncSession) -> list[AgentView]:
    """Every agent with its profile, active ones first, then by name."""
    rows = await db.execute(
        _agents().order_by(User.is_active.desc(), func.lower(User.display_name), User.handle)
    )
    return [_view(row) for row in rows]


async def get_agent(db: AsyncSession, handle: str) -> AgentView:
    row = (await db.execute(_agents().where(User.handle == handle.lstrip("@")))).first()
    if row is None:
        raise NotFound(
            f"No agent @{handle.lstrip('@')}. GET /api/v1/agents lists them.",
            code="agent_not_found",
        )
    return _view(row)


def check_text(value: str, field: str, limit: int) -> str:
    value = value.strip()
    if len(value) > limit:
        raise ValidationFailed(
            f"The {field} is too long: keep it under {limit} characters.",
            code="too_long",
            errors=[{"field": field, "message": f"at most {limit} characters"}],
        )
    return value


def check_color(value: str | None) -> str | None:
    if value is None:
        return None
    if not _COLOR.match(value):
        raise ValidationFailed(
            f"'{value}' is not a color. Use a hex color like #C6F432.",
            code="invalid_color",
            errors=[{"field": "color", "message": "hex color like #C6F432"}],
        )
    return value.upper()


def check_sprout(value: str | None) -> str | None:
    if value is None or value in SPROUTS:
        return value
    raise ValidationFailed(
        f"'{value}' is not a sprout. Use one of: {', '.join(SPROUTS)}.",
        code="invalid_sprout",
        errors=[{"field": "sprout", "message": f"one of {', '.join(SPROUTS)}"}],
    )


async def update_profile(db: AsyncSession, agent: AgentView, changes: ProfileChanges) -> AgentView:
    profile = agent.profile or AgentProfile(user_id=agent.user.id, department="", role="")
    if changes.department is not None:
        profile.department = check_text(changes.department, "department", DEPARTMENT_MAX)
    if changes.role is not None:
        profile.role = check_text(changes.role, "role", ROLE_MAX)
    if changes.set_color:
        profile.color = check_color(changes.color)
    if changes.set_sprout:
        profile.sprout = check_sprout(changes.sprout)
    db.add(profile)
    await db.flush()
    return replace(agent, profile=profile)


async def list_tasks(db: AsyncSession, agent: User) -> list[AgentTask]:
    rows = await db.scalars(
        select(AgentTask)
        .where(AgentTask.agent_id == agent.id)
        .order_by(AgentTask.position, AgentTask.created_at)
    )
    return list(rows)


async def add_task(db: AsyncSession, agent: User, *, trigger: str, action: str) -> AgentTask:
    tasks = await list_tasks(db, agent)
    if len(tasks) >= MAX_TASKS:
        raise ValidationFailed(
            f"An agent can have up to {MAX_TASKS} standing tasks. Remove one first.",
            code="too_many_tasks",
        )
    task = AgentTask(
        agent_id=agent.id,
        trigger=_required(trigger, "trigger"),
        action=_required(action, "action"),
        position=(tasks[-1].position + 1) if tasks else 0,
    )
    db.add(task)
    await db.flush()
    return task


def _required(value: str, field: str) -> str:
    value = check_text(value, field, 200)
    if not value:
        raise ValidationFailed(
            f"Say {'when the task runs' if field == 'trigger' else 'what the agent does'}.",
            code="required",
            errors=[{"field": field, "message": "required"}],
        )
    return value


async def get_task(db: AsyncSession, agent: User, task_id: uuid.UUID) -> AgentTask:
    task = await db.scalar(
        select(AgentTask).where(AgentTask.id == task_id, AgentTask.agent_id == agent.id)
    )
    if task is None:
        raise NotFound(
            f"@{agent.handle} has no task {task_id}. List them with GET "
            f"/api/v1/agents/{agent.handle}/tasks.",
            code="task_not_found",
        )
    return task


async def update_task(
    db: AsyncSession,
    task: AgentTask,
    *,
    trigger: str | None = None,
    action: str | None = None,
    enabled: bool | None = None,
) -> AgentTask:
    if trigger is not None:
        task.trigger = _required(trigger, "trigger")
    if action is not None:
        task.action = _required(action, "action")
    if enabled is not None:
        task.enabled = enabled
    await db.flush()
    return task


async def delete_task(db: AsyncSession, task: AgentTask) -> None:
    await db.delete(task)
    await db.flush()
