"""Share a saved table of projects with people and groups (RAD-188)."""

import uuid

from fastapi import APIRouter

from radicle.docket.api.planning_table import today_in
from radicle.docket.api.planning_views import open_view
from radicle.docket.api.schemas.planning_sharing import PlanShareIn, PlanSharesIn
from radicle.docket.api.schemas.planning_views import PlanViewOut
from radicle.docket.api.schemas.projects import CandidateGroup, CandidatePerson, MemberCandidates
from radicle.docket.services import planning_sharing
from radicle.platform.api.deps import AppSettings, CurrentPrincipal, Db, LinkBase

router = APIRouter(prefix="/planning", tags=["planning"])


@router.get("/people", response_model=MemberCandidates)
async def known_people(principal: CurrentPrincipal, db: Db) -> MemberCandidates:
    """Who you can pick to lead a project or to share a view with: the people, agents and
    groups of your projects, and your own groups."""
    found = await planning_sharing.known(db, principal.user)
    return MemberCandidates(
        people=[
            CandidatePerson(handle=u.handle, display_name=u.display_name, kind=u.kind)
            for u in found.people
        ],
        groups=[CandidateGroup(name=g.name, description=g.description) for g in found.groups],
    )


def _wanted(rows: list[PlanShareIn]) -> list[planning_sharing.Share]:
    return [planning_sharing.Share(r.name, r.can_edit) for r in rows]


@router.put("/views/{view_id}/shares", response_model=PlanViewOut)
async def share_view(
    view_id: uuid.UUID,
    body: PlanSharesIn,
    principal: CurrentPrincipal,
    db: Db,
    settings: AppSettings,
    base: LinkBase,
) -> PlanViewOut:
    """Say who sees the view and who may change it. Sharing it never lets anyone into a
    project: each person sees the rows of their own projects."""
    await planning_sharing.share(
        db,
        principal.user,
        view_id,
        people=_wanted(body.people),
        group_names=_wanted(body.groups),
    )
    return await open_view(db, principal.user, view_id, today_in(settings), base)
