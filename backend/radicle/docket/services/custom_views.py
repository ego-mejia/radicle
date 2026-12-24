"""Views someone saved from a chat (RAD-178, ADR 0075).

- A view is its owner's, plus whoever it is shared with: people, or everyone in a project.
- It keeps what each block asks for. The figures are worked out for whoever opens it, with
  their permissions, so sharing a view never shares anyone's tickets.
- Only its owner changes it; the rest may keep a copy of their own.
"""

import uuid
from collections.abc import Sequence
from dataclasses import dataclass
from typing import Any

from sqlalchemy import func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from radicle.docket.core import permissions
from radicle.docket.db.models import CustomView, CustomViewShare, User
from radicle.docket.services import view_render, view_spec
from radicle.docket.services.access import project_access
from radicle.docket.services.view_render import Opened
from radicle.platform.db.models import utcnow
from radicle.platform.errors import Forbidden, NotFound, ValidationFailed
from radicle.platform.services import users

MAX_TITLE = 120
MAX_DESCRIPTION = 500
MAX_VIEWS = 100
MAX_SHARES = 50


@dataclass(frozen=True)
class Draft:
    """A view before it is saved."""

    title: str
    blocks: list[Any]  # as view_spec reads them
    range: view_spec.Range = "week"
    query: str | None = None
    description: str = ""


def _invalid(field: str, message: str) -> ValidationFailed:
    return ValidationFailed(message, errors=[{"field": field, "message": "invalid"}])


def draft(
    title: str,
    blocks: Any,
    range: view_spec.Range = "week",
    query: str | None = None,
    description: str = "",
) -> Draft:
    """A view with everything checked, except what only its reader can say."""
    name, about = " ".join(title.split()), description.strip()
    if not 1 <= len(name) <= MAX_TITLE:
        raise _invalid("title", f"Give the view a title of up to {MAX_TITLE} characters.")
    if len(about) > MAX_DESCRIPTION:
        raise _invalid("description", f"Keep the description under {MAX_DESCRIPTION} characters.")
    return Draft(name, view_spec.parse(blocks), range, (query or "").strip() or None, about)


async def show(db: AsyncSession, o: Opened, d: Draft) -> list[dict[str, Any]]:
    """What a view that isn't saved looks like for who is making it."""
    await view_render.check(db, o, d.query, d.blocks)
    return await view_render.render(db, o, d.query, d.blocks)


def _mine_or_shared(user: User) -> Any:
    shared = select(CustomViewShare.view_id).where(
        or_(
            CustomViewShare.user_id == user.id,
            CustomViewShare.project_id.in_(permissions.visible_project_ids(user)),
        )
    )
    return or_(CustomView.owner_id == user.id, CustomView.id.in_(shared))


async def list_views(db: AsyncSession, user: User) -> list[CustomView]:
    """The ones someone made and the ones shared with them, by title."""
    found = await db.scalars(
        select(CustomView)
        .where(_mine_or_shared(user))
        .order_by(func.lower(CustomView.title), CustomView.created_at)
    )
    return list(found)


async def get(db: AsyncSession, user: User, view_id: uuid.UUID) -> CustomView:
    view = await db.scalar(
        select(CustomView).where(CustomView.id == view_id, _mine_or_shared(user))
    )
    if view is None:
        raise NotFound("That view doesn't exist or isn't shared with you.", code="view_not_found")
    return view


async def owned(db: AsyncSession, user: User, view_id: uuid.UUID) -> CustomView:
    view = await get(db, user, view_id)
    if view.owner_id != user.id:
        raise Forbidden(
            f"Only {view.owner.display_name}, who made this view, can change it. "
            "Save a copy to have your own."
        )
    return view


def saved(view: CustomView) -> Draft:
    """The view as it was saved. A block the kit no longer has would fail here, with a clear
    error, and not halfway through a page."""
    return draft(view.title, view.blocks, view.range, view.query, view.description)  # type: ignore[arg-type]


async def create(db: AsyncSession, o: Opened, d: Draft) -> CustomView:
    await view_render.check(db, o, d.query, d.blocks)
    return await add(db, o.user, d)


async def add(db: AsyncSession, user: User, d: Draft) -> CustomView:
    """Save it without looking at what it asks for: a view from another Radicle may name a
    project that isn't here yet."""
    mine = select(func.count()).where(CustomView.owner_id == user.id)
    if (await db.scalar(mine) or 0) >= MAX_VIEWS:
        raise _invalid("title", f"You have {MAX_VIEWS} saved views. Delete one first.")
    view = CustomView(owner_id=user.id, shares=[])
    _write(view, d)
    db.add(view)
    await db.flush()
    await db.refresh(view, ["owner"])
    return view


def _write(view: CustomView, d: Draft) -> None:
    view.title, view.description = d.title, d.description
    view.range, view.query = d.range, d.query
    view.blocks = view_spec.dump(d.blocks)


async def update(
    db: AsyncSession, o: Opened, view_id: uuid.UUID, changes: dict[str, Any]
) -> CustomView:
    """`changes` has only what changes: title, description, range, query or blocks."""
    view = await owned(db, o.user, view_id)
    now = {k: getattr(view, k) for k in ("title", "description", "range", "query", "blocks")}
    d = draft(**(now | changes))
    if "blocks" in changes or "query" in changes:
        await view_render.check(db, o, d.query, d.blocks)
    _write(view, d)
    view.updated_at = utcnow()
    await db.flush()
    return view


async def copy(db: AsyncSession, user: User, view_id: uuid.UUID) -> CustomView:
    """Anyone who can open it may keep their own, shared with nobody."""
    return await add(db, user, saved(await get(db, user, view_id)))


async def delete(db: AsyncSession, user: User, view_id: uuid.UUID) -> None:
    await db.delete(await owned(db, user, view_id))
    await db.flush()


async def share(
    db: AsyncSession,
    user: User,
    view_id: uuid.UUID,
    *,
    people: Sequence[str],
    projects: Sequence[str],
) -> CustomView:
    """Who may open it, all at once: whoever isn't listed stops seeing it."""
    view = await owned(db, user, view_id)
    if len(people) + len(projects) > MAX_SHARES:
        raise _invalid("people", f"Share with up to {MAX_SHARES} people and projects.")
    wanted: set[tuple[str, uuid.UUID]] = set()
    for handle in people:
        person = await users.get_by_handle(db, handle)
        if person.id != user.id:
            wanted.add(("user_id", person.id))
    for key in projects:
        wanted.add(("project_id", (await project_access(db, user, key)).project.id))
    for old in list(view.shares):
        have = ("user_id", old.user_id) if old.user_id else ("project_id", old.project_id)
        if have in wanted:
            wanted.discard(have)
        else:
            view.shares.remove(old)
    for kind, target in wanted:
        db.add(CustomViewShare(view_id=view.id, **{kind: target}))
    await db.flush()
    await db.refresh(view, ["shares"])
    return view
