"""Finding skills by what they do (ADR 0080), for everyone signed in."""

from typing import Annotated

from fastapi import APIRouter, Query

from radicle.docket.api.schemas.skill_search import SkillSearchOut
from radicle.docket.services import skill_search
from radicle.platform.api.deps import CurrentPrincipal, Db

router = APIRouter(tags=["skills"])


@router.get("/skill-search", response_model=SkillSearchOut)
async def search_skills(
    _: CurrentPrincipal,
    db: Db,
    q: Annotated[str, Query(min_length=2, max_length=300, description="What it should do")],
    limit: Annotated[int, Query(ge=1, le=20)] = 8,
) -> SkillSearchOut:
    """The skills most like what you describe, best first and with why: the ones here and the
    ones of the packages, installed or not. Nothing leaves this computer."""
    return SkillSearchOut.build(await skill_search.find(db, q, limit))
