"""Who sees a saved table of projects, and who may change it (RAD-188, ADR 0064). Sharing it
never lets anyone into a project: each person sees the rows of their own."""

import uuid
from collections.abc import Sequence
from dataclasses import dataclass

from sqlalchemy import func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from radicle.docket.db.models import (
    Group,
    PlanningView,
    PlanningViewShare,
    ProjectGroupRole,
    ProjectMember,
    User,
    UserKind,
)
from radicle.docket.services import planning_views, projects
from radicle.platform.db.models import GroupMember
from radicle.platform.services import groups, users

MAX_SHARES = 50


@dataclass(frozen=True)
class Share:
    who: str  # a handle or a group name
    can_edit: bool = False


async def known(db: AsyncSession, user: User) -> projects.Candidates:
    """Who to offer: the people, agents and groups of the user's projects, and their own
    groups. Nobody else's name shows."""
    mine = [s.project.id for s in await projects.list_projects(db, user)]
    own = await groups.group_ids(db, user)
    with_role = select(ProjectGroupRole.group_id).where(ProjectGroupRole.project_id.in_(mine))
    direct = select(ProjectMember.user_id).where(ProjectMember.project_id.in_(mine))
    through = select(GroupMember.user_id).where(
        or_(GroupMember.group_id.in_(with_role), GroupMember.group_id.in_(own))
    )
    people = await db.scalars(
        select(User)
        .where(
            User.is_active,
            User.kind != UserKind.system,
            or_(User.id.in_(direct), User.id.in_(through)),
        )
        .order_by(func.lower(User.display_name))
    )
    found = await db.scalars(
        select(Group)
        .where(or_(Group.id.in_(with_role), Group.id.in_(own)))
        .order_by(func.lower(Group.name))
    )
    return projects.Candidates(people=list(people), groups=list(found))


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
