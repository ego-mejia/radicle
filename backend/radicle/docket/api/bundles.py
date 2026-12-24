"""The .radicle file (ADR 0054): share an agent, a skill or a prompt with another Radicle.

Everyone signed in may export, like the agent's folder. Nothing in a file is a secret.
"""

from typing import Annotated, Any

from fastapi import APIRouter, Query, Response

from radicle.docket.services import bundle_format, bundles
from radicle.platform.api.deps import CurrentPrincipal, Db

router = APIRouter(tags=["bundles"])
FILE: dict[int | str, dict[str, Any]] = {
    200: {"content": {bundle_format.MEDIA_TYPE: {}}, "description": "The .radicle file (a zip)"}
}
Version = Annotated[int | None, Query(ge=1, description="Another version than the default")]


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
