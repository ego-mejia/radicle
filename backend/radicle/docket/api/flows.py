"""Flows (RAD-113): global templates and each project's own flows, with versions.

Pass ?project=KEY to work in a project: its own flows plus the templates it has not
overridden. Without it, the calls are about the global templates.
"""

from typing import Annotated

from fastapi import APIRouter, Query

from radicle.docket.api.schemas.flows import (
    FlowCreate,
    FlowDetail,
    FlowOut,
)
from radicle.docket.services import flows
from radicle.platform.api.deps import CurrentPrincipal, Db
from radicle.platform.services import audit

router = APIRouter(tags=["flows"])

ProjectKey = Annotated[
    str | None, Query(description="Project key; leave out for the global templates")
]


@router.get("/flows", response_model=list[FlowOut])
async def list_flows(
    principal: CurrentPrincipal, db: Db, project: ProjectKey = None
) -> list[FlowOut]:
    """The project's flows and the templates it has not overridden, by name."""
    return [FlowOut.build(v) for v in await flows.list_flows(db, principal.user, project)]


@router.post("/flows", response_model=FlowDetail, status_code=201)
async def create_flow(body: FlowCreate, principal: CurrentPrincipal, db: Db) -> FlowDetail:
    """A new flow as draft v1. With project and based_on, the project's copy of a template."""
    view = await flows.create_flow(db, principal.user, **body.model_dump())
    audit.record(
        db,
        principal.user,
        "flow.create",
        target_type="flow",
        target_id=view.flow.slug,
        project_id=view.flow.project_id,
    )
    return FlowDetail.build(view)


@router.get("/flows/{slug}", response_model=FlowDetail)
async def get_flow(
    slug: str, principal: CurrentPrincipal, db: Db, project: ProjectKey = None
) -> FlowDetail:
    """The project's own flow, or else the global template with that slug."""
    return FlowDetail.build(await flows.get_flow(db, principal.user, slug, project))
