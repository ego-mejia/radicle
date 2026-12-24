"""The .radicle file (ADR 0054): share an agent, a skill, a prompt or a view with another
Radicle.

Everyone signed in may export, like the agent's folder. Nothing in a file is a secret.
Importing puts each version in To approve; who may import depends on what the file brings.
"""

import uuid
from typing import Annotated, Any

from fastapi import APIRouter, File, Form, Query, Response, UploadFile

from radicle.docket.api.schemas.bundles import BundlePlanOut
from radicle.docket.services import bundle_format, bundle_import, bundles
from radicle.platform.api.deps import CurrentPrincipal, Db
from radicle.platform.services import audit

router = APIRouter(tags=["bundles"])
FILE: dict[int | str, dict[str, Any]] = {
    200: {"content": {bundle_format.MEDIA_TYPE: {}}, "description": "The .radicle file (a zip)"}
}
Version = Annotated[int | None, Query(ge=1, description="Another version than the default")]
Upload = Annotated[UploadFile, File(description="The .radicle file")]
Target = Annotated[
    str | None, Form(description="Prompts only: the agent that takes it, if not its own")
]


def _file(export: bundles.Export) -> Response:
    return Response(
        export.data,
        media_type=bundle_format.MEDIA_TYPE,
        headers={"Content-Disposition": f'attachment; filename="{export.filename}"'},
    )


@router.get("/agents/{handle}/bundle", response_class=Response, responses=FILE)
async def export_agent_bundle(handle: str, _: CurrentPrincipal, db: Db) -> Response:
    """The agent as a .radicle file: its folder (prompt in use, approved skills, permissions,
    tasks and evals) and manifest.json. Never a token."""
    return _file(await bundles.export_agent(db, handle))


@router.get("/agents/{handle}/prompt/bundle", response_class=Response, responses=FILE)
async def export_prompt_bundle(
    handle: str, _: CurrentPrincipal, db: Db, version: Version = None
) -> Response:
    """The agent's prompt as a .radicle file: the version in use, or the newest one."""
    return _file(await bundles.export_prompt(db, handle, version))


@router.get("/skills/{slug}/bundle", response_class=Response, responses=FILE)
async def export_skill_bundle(
    slug: str, _: CurrentPrincipal, db: Db, version: Version = None
) -> Response:
    """The skill as a .radicle file: its newest approved version, or the newest one."""
    return _file(await bundles.export_skill(db, slug, version))


@router.get("/views/{view_id}/bundle", response_class=Response, responses=FILE)
async def export_view_bundle(view_id: uuid.UUID, principal: CurrentPrincipal, db: Db) -> Response:
    """A saved view you can open as a .radicle file: its blocks and what each one asks for,
    never its numbers nor who sees it."""
    return _file(await bundles.export_view(db, principal.user, view_id))


@router.get("/assistant/tours/{tour_id}/bundle", response_class=Response, responses=FILE)
async def export_tour_bundle(tour_id: uuid.UUID, principal: CurrentPrincipal, db: Db) -> Response:
    """A tour of Help as a .radicle file: only its steps."""
    return _file(await bundles.export_tour(db, principal.user, tour_id))


@router.post("/bundles/preview", response_model=BundlePlanOut)
async def preview_bundle(
    principal: CurrentPrincipal, db: Db, file: Upload, agent: Target = None
) -> BundlePlanOut:
    """What the file brings and what importing it would create, update or leave as it is.
    Writes nothing."""
    data = await file.read(bundle_format.MAX_BYTES + 1)
    return BundlePlanOut.build(await bundle_import.preview(db, principal.user, data, agent=agent))


@router.post("/bundles/import", response_model=BundlePlanOut)
async def import_bundle(
    principal: CurrentPrincipal, db: Db, file: Upload, agent: Target = None
) -> BundlePlanOut:
    """Import the file: every skill and prompt version waits in To approve, and a view or a tour
    is yours at once. Importing it twice changes nothing the second time."""
    data = await file.read(bundle_format.MAX_BYTES + 1)
    plan = await bundle_import.run(db, principal.user, data, agent=agent)
    audit.record(
        db,
        principal.user,
        "bundle.import",
        target_type=plan.kind,
        target_id=plan.items[0].ref,
        file=file.filename,
        agent=agent.lstrip("@").lower() if agent else None,
        items=[f"{i.kind}:{i.ref}:{i.action}:{i.version}" for i in plan.items],
    )
    return BundlePlanOut.build(plan)
