"""The public link of a saved table of projects (RAD-188)."""

import uuid

from fastapi import APIRouter, Response
from fastapi.responses import HTMLResponse

from radicle.docket.api.planning_table import today_in
from radicle.docket.api.planning_views import open_view
from radicle.docket.api.schemas.planning_links import PublicPlanOut, PublicPlanRow
from radicle.docket.api.schemas.planning_views import PlanViewOut
from radicle.docket.db.models import ProjectColor
from radicle.docket.services import planning_links, planning_table, planning_views
from radicle.platform.api import public_html
from radicle.platform.api.deps import AppSettings, CurrentPrincipal, Db, LinkBase

router = APIRouter(prefix="/planning", tags=["planning"])
pages = APIRouter(include_in_schema=False)


@router.post("/views/{view_id}/link", response_model=PlanViewOut, status_code=201)
async def publish_view(
    view_id: uuid.UUID, principal: CurrentPrincipal, db: Db, settings: AppSettings, base: LinkBase
) -> PlanViewOut:
    """A read-only link that opens without an account. It shows only the projects you
    administer, with the view's columns."""
    await planning_links.publish(db, principal.user, view_id)
    return await open_view(db, principal.user, view_id, today_in(settings), base)


@router.delete("/views/{view_id}/link", response_model=PlanViewOut)
async def revoke_link(
    view_id: uuid.UUID, principal: CurrentPrincipal, db: Db, settings: AppSettings, base: LinkBase
) -> PlanViewOut:
    """The link stops opening now. A new one will have another address."""
    await planning_links.unpublish(db, principal.user, view_id)
    return await open_view(db, principal.user, view_id, today_in(settings), base)


@router.get("/pub/{token}", response_model=PublicPlanOut)
async def open_public(token: str, db: Db, settings: AppSettings, response: Response) -> object:
    """A view by its public link, without an account."""
    view, rows = await planning_links.open_public(db, token, today=today_in(settings))
    response.headers["Cache-Control"] = "no-store"
    columns = planning_views.columns(view)

    def one(r: planning_table.Row) -> PublicPlanRow:
        values = {
            "lead": r.lead.display_name if r.lead else None,
            "start": r.start,
            "end": r.end,
            "progress": r.percent,
            "state": r.state,
            "next": r.next_milestone,
        }
        shown = {k: v for k, v in values.items() if k in columns}
        return PublicPlanRow(
            project_key=r.project.key,
            project_name=r.project.name,
            project_color=ProjectColor(r.project.color),
            lead=shown.get("lead"),
            start=shown.get("start"),
            end=shown.get("end"),
            percent=shown.get("progress"),
            state=shown.get("state"),
            next_milestone=shown.get("next"),
            next_date=r.next_date if "next" in columns else None,
        )

    return PublicPlanOut(
        name=view.name,
        columns=columns,
        rows=[one(r) for r in rows],
        updated_at=view.updated_at,
    )


@pages.get("/plan/{token}", response_class=HTMLResponse)
async def public_page(token: str, db: Db) -> HTMLResponse:
    return public_html.page(found=await planning_links.is_public(db, token))
