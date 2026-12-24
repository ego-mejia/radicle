"""The public link of a saved table of projects (RAD-188, ADR 0064): read-only, without an
account, until its owner revokes it. It shows only projects the owner administers, checked
every time it opens."""

import uuid
from datetime import date

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from radicle.docket.db.models import PlanningView, User
from radicle.docket.services import planning_table, planning_views
from radicle.platform.db.models import utcnow
from radicle.platform.errors import Forbidden, NotFound
from radicle.platform.security import new_public_token
from radicle.platform.services import audit


async def publish(db: AsyncSession, user: User, view_id: uuid.UUID) -> PlanningView:
    """A link that opens without an account. Asking again keeps the one there is."""
    view = await planning_views.owned(db, user, view_id)
    if view.public_token is None:
        await planning_views.set_public(db, user, view)
        if not view.config["public"]:
            raise Forbidden(
                "A public link only shows projects you administer, and this view has none. "
                "Ask an admin of one of them to make it."
            )
        view.public_token, view.public_by = new_public_token(), user.id
        view.public_at = utcnow()
        audit.record(
            db, user, "planning.link_create", target_type="planning_view", target_id=view.id
        )
        await db.flush()
    return view


async def unpublish(db: AsyncSession, user: User, view_id: uuid.UUID) -> PlanningView:
    view = await planning_views.owned(db, user, view_id)
    if view.public_token is not None:
        view.public_token = view.public_by = view.public_at = None
        audit.record(
            db, user, "planning.link_revoke", target_type="planning_view", target_id=view.id
        )
        await db.flush()
    return view


async def _public(db: AsyncSession, token: str) -> tuple[PlanningView, User]:
    view = await db.scalar(select(PlanningView).where(PlanningView.public_token == token))
    maker = await db.get(User, view.public_by) if view and view.public_by else None
    if view is None or maker is None or not maker.is_active:
        raise NotFound("This link doesn't open anymore. Ask whoever sent it for a new one.")
    return view, maker


async def is_public(db: AsyncSession, token: str) -> bool:
    try:
        await _public(db, token)
    except NotFound:
        return False
    return True


async def open_public(
    db: AsyncSession, token: str, *, today: date
) -> tuple[PlanningView, list[planning_table.Row]]:
    view, maker = await _public(db, token)
    allowed = set(view.config.get("public", []))
    shown = [p for p in await planning_views.administered(db, maker) if str(p.id) in allowed]
    return view, await planning_views.rows_for(db, maker, view, shown, today)
