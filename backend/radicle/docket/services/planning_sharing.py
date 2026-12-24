"""Who sees a saved table of projects, and who may change it (RAD-188, ADR 0064). Sharing it
never lets anyone into a project: each person sees the rows of their own."""

import uuid
from collections.abc import Sequence
from dataclasses import dataclass

from sqlalchemy.ext.asyncio import AsyncSession

from radicle.docket.db.models import PlanningView, PlanningViewShare, User
from radicle.docket.services import planning_views
from radicle.platform.services import groups, users

MAX_SHARES = 50


@dataclass(frozen=True)
class Share:
    who: str  # a handle or a group name
    can_edit: bool = False


async def share(
    db: AsyncSession,
    user: User,
    view_id: uuid.UUID,
    *,
    people: Sequence[Share],
    group_names: Sequence[Share],
) -> PlanningView:
    """Who sees the view, all at once: whoever isn't listed stops seeing it."""
    view = await planning_views.owned(db, user, view_id)
    if len(people) + len(group_names) > MAX_SHARES:
        raise planning_views.invalid(
            "people", f"Share with up to {MAX_SHARES} people and groups; use a group."
        )
    wanted: dict[tuple[str, uuid.UUID], bool] = {}
    for s in people:
        person = await users.get_by_handle(db, s.who)
        if person.id != user.id:
            wanted["user", person.id] = s.can_edit
    for s in group_names:
        wanted["group", (await groups.get_group(db, s.who)).id] = s.can_edit
    for old in list(view.shares):
        key = ("user", old.user_id) if old.user_id else ("group", old.group_id)
        if key in wanted:
            old.can_edit = wanted.pop(key)
        else:
            view.shares.remove(old)
    for (kind, target), can_edit in wanted.items():
        db.add(PlanningViewShare(view_id=view.id, can_edit=can_edit, **{f"{kind}_id": target}))
    await db.flush()
    await db.refresh(view, ["shares"])
    return view
