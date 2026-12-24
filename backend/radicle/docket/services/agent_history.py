"""What changed in an agent and who did it (RAD-208): its skills, prompt, permissions, look and
tasks. It comes from the audit log, so it goes back as far as the log keeps."""

from dataclasses import dataclass, field
from datetime import datetime
from typing import Any

from sqlalchemy import and_, or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from radicle.docket.db.models import AuditEntry, User

SHOWN = 100
# What each entry of the log is, for who reads the agent's page.
KINDS = {
    "agent.create": "created",
    "agent.update": "updated",
    "agent.profile_update": "updated",
    "agent.task_add": "task_added",
    "agent.task_update": "task_changed",
    "agent.task_delete": "task_removed",
    "agent.prompt_propose": "prompt_proposed",
    "agent.prompt_approve": "prompt_approved",
    "agent.prompt_reject": "prompt_rejected",
    "skill.assign": "skill_added",
    "skill.unassign": "skill_removed",
    "bundle.import": "imported",
}
# The parts of an agent its page shows; the rest of what the log keeps (an email) stays there.
PARTS = ("display_name", "department", "role", "color", "sprout", "mcp_tools")


@dataclass(frozen=True)
class Change:
    id: int
    at: datetime
    by: str | None  # None: Radicle itself
    what: str
    skill: str | None = None
    version: int | None = None
    task: str | None = None
    parts: list[str] = field(default_factory=list)


def _read(entry: AuditEntry, by: str | None) -> Change | None:
    details: dict[str, Any] = entry.details
    before, after = details.get("before") or {}, details.get("after") or {}
    what = KINDS[entry.action]
    if what == "updated":
        parts = [p for p in PARTS if before.get(p) != after.get(p)]
        on = after.get("is_active")
        if on is not None and before.get("is_active") != on:
            what = "turned_on" if on else "turned_off"
        elif not parts:
            return None  # saved without changing anything its page shows
        return Change(entry.id, entry.created_at, by, what, parts=parts)
    return Change(
        entry.id,
        entry.created_at,
        by,
        what,
        skill=entry.target_id if entry.target_type == "skill" else None,
        version=details.get("version"),
        task=(after or before).get("action") if what.startswith("task_") else None,
    )


async def of(db: AsyncSession, agent: User) -> list[Change]:
    """The newest changes of an agent, newest first."""
    itself = and_(
        AuditEntry.target_type.in_(("user", "agent")), AuditEntry.target_id == agent.handle
    )
    skills = and_(
        AuditEntry.target_type == "skill", AuditEntry.details["agent"].astext == agent.handle
    )
    rows = await db.execute(
        select(AuditEntry, User.handle)
        .outerjoin(User, User.id == AuditEntry.actor_id)
        .where(AuditEntry.action.in_(KINDS), or_(itself, skills))
        .order_by(AuditEntry.id.desc())
        .limit(SHOWN)
    )
    return [change for entry, by in rows.all() if (change := _read(entry, by))]
