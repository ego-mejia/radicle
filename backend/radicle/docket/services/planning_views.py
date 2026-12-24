"""Saved tables of projects (RAD-188, ADR 0064).

- A view is its owner's, plus whoever it is shared with, to see it or to change it
  (`planning_sharing.py`).
- A view keeps the projects chosen when it was saved. Each person sees only the rows of
  projects they can see, and nothing says that there are others.
- The public link shows only projects its owner administers, checked every time it opens.
  Someone who can change the view can't add a project to the link: only the owner does
  (`planning_links.py`).
"""

import uuid
from collections.abc import Mapping, Sequence
from dataclasses import dataclass
from datetime import date
from typing import Any, TypedDict

from sqlalchemy import func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from radicle.docket.db.models import PlanningView, PlanningViewShare, Project, ProjectRole, User
from radicle.docket.services import planning_table, projects
from radicle.platform.db.models import GroupMember, utcnow
from radicle.platform.errors import Forbidden, NotFound, ValidationFailed
from radicle.platform.services import groups, users

MAX_NAME = 120
MAX_VIEWS = 100


class Typed(TypedDict, total=False):
    """What someone typed for a project in the table: its dates and who leads it. Without a
    field, it stays as it was; None clears it."""

    start: date | None
    end: date | None
    lead: str | None  # handle


@dataclass(frozen=True)
class Table:
    """What to save of a table. None keeps what the view had."""

    projects: Sequence[str] | None = None  # keys, in order
    columns: Sequence[str] | None = None
    states: Sequence[str] | None = None  # empty: every state
    typed: Mapping[str, Typed] | None = None  # by project key; the rest stay as they were


@dataclass(frozen=True)
class Opened:
    """A view as one person sees it."""

    view: PlanningView
    can_edit: bool
    projects: list[str]  # the keys they can see, in the view's order
    rows: list[planning_table.Row]


def invalid(field: str, message: str) -> ValidationFailed:
    return ValidationFailed(message, errors=[{"field": field, "message": "invalid"}])


def _not_found() -> NotFound:
    return NotFound("That planning view doesn't exist or isn't shared with you.")


def _name(raw: str) -> str:
    name = raw.strip()
    if not 1 <= len(name) <= MAX_NAME:
        raise invalid("name", f"Give the view a name of up to {MAX_NAME} characters.")
    return name


def _among(field: str, given: Sequence[str], valid: Sequence[str]) -> list[str]:
    wrong = [v for v in given if v not in valid]
    if wrong:
        raise invalid(field, f"Unknown {field}: {', '.join(wrong)}. Use {', '.join(valid)}.")
    return [v for v in valid if v in given]


def columns(view: PlanningView) -> list[str]:
    return list(view.config.get("columns") or planning_table.COLUMNS)


def states(view: PlanningView) -> list[str]:
    return list(view.config.get("states") or [])


async def _typed(db: AsyncSession, row: Typed) -> dict[str, str | None]:
    """The sent fields as the config keeps them: ISO dates and the lead's id."""
    out: dict[str, str | None] = {}
    if "start" in row:
        out["start"] = row["start"].isoformat() if row["start"] else None
    if "end" in row:
        out["end"] = row["end"].isoformat() if row["end"] else None
    if "lead" in row:
        lead = row["lead"]
        out["lead"] = str((await users.get_by_handle(db, lead)).id) if lead else None
    return out


async def _config(
    db: AsyncSession, user: User, table: Table, old: dict[str, Any]
) -> dict[str, Any]:
    """The view's config after `table`. Rows the user can't see stay as they were."""
    mine = {s.project.key.upper(): s.project for s in await projects.list_projects(db, user)}
    seen = {str(p.id) for p in mine.values()}
    config = dict(old)
    if table.projects is not None or "projects" not in old:
        keys = [projects.normalize_key(k) for k in table.projects or mine]
        unknown = [k for k in dict.fromkeys(keys) if k not in mine]
        if unknown:
            raise invalid(
                "projects", f"You can't see {', '.join(unknown)}. Use keys of your projects."
            )
        chosen = [str(mine[k].id) for k in dict.fromkeys(keys)]
        config["projects"] = chosen + [i for i in old.get("projects", []) if i not in seen]
    if table.columns is not None:
        config["columns"] = _among("columns", table.columns, planning_table.COLUMNS)
    if table.states is not None:
        config["states"] = _among("states", table.states, planning_table.STATES)
    if table.typed is not None:
        kept = dict(old.get("typed", {}))
        for raw, row in table.typed.items():
            key = projects.normalize_key(raw)
            if key not in mine:
                raise invalid("rows", f"You can't see {key}. Use keys of your projects.")
            values = kept.get(str(mine[key].id), {}) | await _typed(db, row)
            values = {k: v for k, v in values.items() if v}
            if "start" in values and "end" in values and values["end"] < values["start"]:
                raise invalid("rows", f"{key} ends before it starts. Check its dates.")
            kept[str(mine[key].id)] = values
        config["typed"] = {k: v for k, v in kept.items() if v}
    return config


async def _level(db: AsyncSession, user: User, view: PlanningView) -> str | None:
    """owner, edit, see or None."""
    if view.owner_id == user.id:
        return "owner"
    mine = await groups.group_ids(db, user)
    found = [s for s in view.shares if s.user_id == user.id or s.group_id in mine]
    if not found:
        return None
    return "edit" if any(s.can_edit for s in found) else "see"


async def _load(db: AsyncSession, user: User, view_id: uuid.UUID) -> tuple[PlanningView, str]:
    view = await db.get(PlanningView, view_id)
    level = await _level(db, user, view) if view else None
    if view is None or level is None:
        raise _not_found()
    return view, level


async def owned(db: AsyncSession, user: User, view_id: uuid.UUID) -> PlanningView:
    view, level = await _load(db, user, view_id)
    if level != "owner":
        raise Forbidden(f"Only {view.owner.display_name}, who made this view, can do that.")
    return view


async def list_views(db: AsyncSession, user: User) -> list[tuple[PlanningView, bool]]:
    """The views the user made or got shared, by name, with whether they may change each."""
    member = select(GroupMember.group_id).where(GroupMember.user_id == user.id)
    shared = select(PlanningViewShare.view_id).where(
        or_(PlanningViewShare.user_id == user.id, PlanningViewShare.group_id.in_(member))
    )
    found = await db.scalars(
        select(PlanningView)
        .where(or_(PlanningView.owner_id == user.id, PlanningView.id.in_(shared)))
        .order_by(func.lower(PlanningView.name), PlanningView.created_at)
    )
    return [(v, await _level(db, user, v) in ("owner", "edit")) for v in found]


async def rows_for(
    db: AsyncSession, user: User, view: PlanningView, shown: Sequence[Project], today: date
) -> list[planning_table.Row]:
    by_id = {str(p.id): p for p in shown}
    chosen = [by_id[i] for i in view.config.get("projects", []) if i in by_id]
    found = await planning_table.rows(db, user, chosen, view.config.get("typed", {}), today=today)
    wanted = states(view)
    return [r for r in found if not wanted or r.state in wanted]


async def open_view(db: AsyncSession, user: User, view_id: uuid.UUID, *, today: date) -> Opened:
    view, level = await _load(db, user, view_id)
    shown = [s.project for s in await projects.list_projects(db, user)]
    rows = await rows_for(db, user, view, shown, today)
    keys = {str(p.id): p.key for p in shown}
    seen = [keys[i] for i in view.config.get("projects", []) if i in keys]
    return Opened(view, level != "see", seen, rows)


async def create(db: AsyncSession, user: User, name: str, table: Table) -> PlanningView:
    mine = select(func.count()).where(PlanningView.owner_id == user.id)
    if (await db.scalar(mine) or 0) >= MAX_VIEWS:
        raise invalid("name", f"You have {MAX_VIEWS} saved views. Delete one first.")
    view = PlanningView(
        owner_id=user.id, name=_name(name), config=await _config(db, user, table, {}), shares=[]
    )
    db.add(view)
    await db.flush()
    await db.refresh(view, ["owner"])
    return view


async def set_public(db: AsyncSession, user: User, view: PlanningView) -> None:
    """The projects its link shows: the chosen ones the owner administers."""
    allowed = {str(p.id) for p in await administered(db, user)}
    chosen = [i for i in view.config.get("projects", []) if i in allowed]
    view.config = view.config | {"public": chosen}


async def update(
    db: AsyncSession, user: User, view_id: uuid.UUID, name: str | None, table: Table
) -> PlanningView:
    view, level = await _load(db, user, view_id)
    if level == "see":
        raise Forbidden(
            f"This view is shared with you to look at. Ask {view.owner.display_name} to let you "
            "change it, or save your own."
        )
    if name is not None:
        view.name = _name(name)
    view.config = await _config(db, user, table, view.config)
    if view.public_token and level == "owner":
        await set_public(db, user, view)
    view.updated_at = utcnow()
    await db.flush()
    return view


async def delete(db: AsyncSession, user: User, view_id: uuid.UUID) -> None:
    await db.delete(await owned(db, user, view_id))
    await db.flush()


async def administered(db: AsyncSession, user: User) -> list[Project]:
    """The projects a public link of theirs may show."""
    found = await projects.list_projects(db, user)
    return [s.project for s in found if s.role is ProjectRole.admin]


async def left_out(db: AsyncSession, user: User, view: PlanningView) -> list[str]:
    """Projects of the view that its public link doesn't show, among the ones the user sees."""
    hidden = set(view.config.get("projects", [])) - set(view.config.get("public", []))
    seen = [s.project for s in await projects.list_projects(db, user)]
    return [p.key for p in seen if str(p.id) in hidden]
