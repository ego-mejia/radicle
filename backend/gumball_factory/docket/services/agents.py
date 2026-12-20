"""Agents as the Agents screen shows them (ADR 0049)."""

import re
from dataclasses import dataclass

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from gumball_factory.docket.db.models import AgentProfile, User, UserKind
from gumball_factory.platform.errors import NotFound, ValidationFailed

_COLOR = re.compile(r"^#[0-9a-fA-F]{6}$")


@dataclass(frozen=True)
class AgentView:
    user: User
    profile: AgentProfile | None


@dataclass(frozen=True)
class ProfileChanges:
    department: str | None = None
    role: str | None = None
    # `set_color` says whether to change it; None then clears it.
    set_color: bool = False
    color: str | None = None


async def list_agents(db: AsyncSession) -> list[AgentView]:
    """Every agent with its profile, active ones first, then by name."""
    rows = await db.execute(
        select(User, AgentProfile)
        .outerjoin(AgentProfile, AgentProfile.user_id == User.id)
        .where(User.kind == UserKind.agent)
        .order_by(User.is_active.desc(), func.lower(User.display_name), User.handle)
    )
    return [AgentView(user=u, profile=p) for u, p in rows]


async def get_agent(db: AsyncSession, handle: str) -> AgentView:
    row = (
        await db.execute(
            select(User, AgentProfile)
            .outerjoin(AgentProfile, AgentProfile.user_id == User.id)
            .where(User.handle == handle.lstrip("@"), User.kind == UserKind.agent)
        )
    ).first()
    if row is None:
        raise NotFound(
            f"No agent @{handle.lstrip('@')}. GET /api/v1/agents lists them.",
            code="agent_not_found",
        )
    return AgentView(user=row[0], profile=row[1])


def _text(value: str, field: str, limit: int) -> str:
    value = value.strip()
    if len(value) > limit:
        raise ValidationFailed(
            f"The {field} is too long: keep it under {limit} characters.",
            code="too_long",
            errors=[{"field": field, "message": f"at most {limit} characters"}],
        )
    return value


def _color(value: str | None) -> str | None:
    if value is None:
        return None
    if not _COLOR.match(value):
        raise ValidationFailed(
            f"'{value}' is not a color. Use a hex color like #C6F432.",
            code="invalid_color",
            errors=[{"field": "color", "message": "hex color like #C6F432"}],
        )
    return value.upper()


async def update_profile(db: AsyncSession, agent: AgentView, changes: ProfileChanges) -> AgentView:
    profile = agent.profile or AgentProfile(user_id=agent.user.id, department="", role="")
    if changes.department is not None:
        profile.department = _text(changes.department, "department", 60)
    if changes.role is not None:
        profile.role = _text(changes.role, "role", 80)
    if changes.set_color:
        profile.color = _color(changes.color)
    db.add(profile)
    await db.flush()
    return AgentView(user=agent.user, profile=profile)
