"""Planning's projects table (RAD-188): save it with a name."""

import uuid
from datetime import date
from typing import cast

from fastapi import APIRouter, Response
from sqlalchemy.ext.asyncio import AsyncSession

from radicle.docket.api.planning_table import person_out, row_out, today_in
from radicle.docket.api.schemas.planning_views import (
    PlanLinkOut,
    PlanShareOut,
    PlanViewIn,
    PlanViewOut,
    PlanViewPatch,
    PlanViewsOut,
    PlanViewSummary,
)
from radicle.docket.db.models import PlanningView, User
from radicle.docket.services import planning_views
from radicle.platform.api.deps import AppSettings, CurrentPrincipal, Db, LinkBase

router = APIRouter(prefix="/planning", tags=["planning"])


def _shares(view: PlanningView) -> list[PlanShareOut]:
    out = []
    for s in view.shares:
        if s.user:
            name, label = s.user.handle, s.user.display_name
        elif s.group:
            name = label = s.group.name
        else:  # pragma: no cover - the table has exactly one
            continue
        kind = "user" if s.user else "group"
        out.append(PlanShareOut(kind=kind, name=name, label=label, can_edit=s.can_edit))
    return sorted(out, key=lambda s: (s.kind, s.label.lower()))


def _summary(view: PlanningView, user: User, can_edit: bool) -> PlanViewSummary:
    return PlanViewSummary(
        id=view.id,
        name=view.name,
        owner=person_out(view.owner),
        mine=view.owner_id == user.id,
        can_edit=can_edit,
        shared_with=_shares(view),
        updated_at=view.updated_at,
    )


async def open_view(
    db: AsyncSession, user: User, view_id: uuid.UUID, today: date, base: str
) -> PlanViewOut:
    found = await planning_views.open_view(db, user, view_id, today=today)
    view, link = found.view, None
    if view.public_token and view.public_at and view.owner_id == user.id:
        link = PlanLinkOut(
            url=f"{base}/plan/{view.public_token}",
            left_out=await planning_views.left_out(db, user, view),
            created_at=view.public_at,
        )
    return PlanViewOut(
        **_summary(view, user, found.can_edit).model_dump(),
        projects=found.projects,
        columns=planning_views.columns(view),
        states=planning_views.states(view),
        rows=[row_out(r) for r in found.rows],
        public_link=link,
    )


def _table(body: PlanViewIn) -> planning_views.Table:
    typed = None
    if body.rows is not None:
        sent = {k: v.model_dump(exclude_unset=True) for k, v in body.rows.items()}
        typed = {k: cast(planning_views.Typed, v) for k, v in sent.items()}
    return planning_views.Table(
        projects=body.projects, columns=body.columns, states=body.states, typed=typed
    )


@router.get("/views", response_model=PlanViewsOut)
async def list_views(principal: CurrentPrincipal, db: Db) -> PlanViewsOut:
    """The views you saved and the ones shared with you."""
    found = await planning_views.list_views(db, principal.user)
    return PlanViewsOut(items=[_summary(v, principal.user, edit) for v, edit in found])


@router.post("/views", response_model=PlanViewOut, status_code=201)
async def create_view(
    body: PlanViewIn, principal: CurrentPrincipal, db: Db, settings: AppSettings, base: LinkBase
) -> PlanViewOut:
    """Save the table with a name. Its projects are fixed when you save it: a project made
    later isn't added by itself."""
    view = await planning_views.create(db, principal.user, body.name, _table(body))
    return await open_view(db, principal.user, view.id, today_in(settings), base)


@router.get("/views/{view_id}", response_model=PlanViewOut)
async def get_view(
    view_id: uuid.UUID, principal: CurrentPrincipal, db: Db, settings: AppSettings, base: LinkBase
) -> PlanViewOut:
    """A saved view with the rows of the projects you can see."""
    return await open_view(db, principal.user, view_id, today_in(settings), base)


@router.patch("/views/{view_id}", response_model=PlanViewOut)
async def update_view(
    view_id: uuid.UUID,
    body: PlanViewPatch,
    principal: CurrentPrincipal,
    db: Db,
    settings: AppSettings,
    base: LinkBase,
) -> PlanViewOut:
    """Change it: its owner, or someone it is shared with to change it. Rows of projects you
    can't see stay as they were."""
    await planning_views.update(db, principal.user, view_id, body.name, _table(body))
    return await open_view(db, principal.user, view_id, today_in(settings), base)


@router.delete("/views/{view_id}", status_code=204)
async def delete_view(view_id: uuid.UUID, principal: CurrentPrincipal, db: Db) -> Response:
    """Its owner deletes it; its public link stops opening."""
    await planning_views.delete(db, principal.user, view_id)
    return Response(status_code=204)
