"""What people rewrote of what an agent wrote, for Pluma and her page (ADR 0078)."""

from datetime import timedelta
from typing import Annotated

from fastapi import APIRouter, Query

from radicle.docket.api.schemas.corrections import (
    CorrectionEstimate,
    CorrectionList,
    CorrectionOut,
)
from radicle.docket.services import corrections, skills
from radicle.platform.api.deps import CurrentPrincipal, Db
from radicle.platform.db.models.base import utcnow

router = APIRouter(tags=["corrections"])


@router.get("/corrections", response_model=CorrectionList)
async def list_corrections(
    principal: CurrentPrincipal,
    db: Db,
    days: Annotated[int, Query(ge=1, le=365, description="How far back")] = 90,
    used: Annotated[
        bool, Query(description="Also the ones already read for a skill version")
    ] = False,
    limit: Annotated[int, Query(ge=1, le=200)] = 50,
) -> CorrectionList:
    """Texts an agent wrote and a person changed, and pages sent back with a comment: only what
    you can see, newest first, with what it costs to learn from them."""
    found = await corrections.listing(db, principal.user, since=utcnow() - timedelta(days=days))
    if not used:
        found = [c for c in found if not c.used_in and not c.left_out]
    return CorrectionList(
        total=len(found),
        items=[CorrectionOut.model_validate(c, from_attributes=True) for c in found[:limit]],
        estimate=CorrectionEstimate.model_validate(
            corrections.estimate(found), from_attributes=True
        ),
    )


@router.get("/skills/{slug}/versions/{number}/corrections", response_model=list[CorrectionOut])
async def list_version_corrections(
    slug: str, number: int, principal: CurrentPrincipal, db: Db
) -> list[CorrectionOut]:
    """The corrections a version's rules come from, of the ones you can see."""
    version = skills.get_version(await skills.get_skill(db, slug), number)
    found = await corrections.listing(db, principal.user, ids=version.corrections)
    return [CorrectionOut.model_validate(c, from_attributes=True) for c in found]
