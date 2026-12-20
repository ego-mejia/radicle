"""Skills (ADR 0049): everyone signed in reads and creates them."""

from fastapi import APIRouter

from gumball_factory.docket.api.schemas.skills import (
    SkillCreate,
    SkillDetail,
    SkillOut,
)
from gumball_factory.docket.services import skills
from gumball_factory.platform.api.deps import CurrentPrincipal, Db
from gumball_factory.platform.services import audit

router = APIRouter(tags=["skills"])


@router.get("/skills", response_model=list[SkillOut])
async def list_skills(_: CurrentPrincipal, db: Db) -> list[SkillOut]:
    """Every skill, by name, with its newest version and the one agents load."""
    return [SkillOut.build(v) for v in await skills.list_skills(db)]


@router.post("/skills", response_model=SkillDetail, status_code=201)
async def create_skill(body: SkillCreate, principal: CurrentPrincipal, db: Db) -> SkillDetail:
    """A new skill with its files as draft v1."""
    view = await skills.create_skill(
        db,
        principal.user,
        slug=body.slug,
        name=body.name,
        description=body.description,
        when_to_use=body.when_to_use,
        project=body.project,
        files=[f.model_dump() for f in body.files],
    )
    audit.record(db, principal.user, "skill.create", target_type="skill", target_id=view.skill.slug)
    return SkillDetail.build(view)


@router.get("/skills/{slug}", response_model=SkillDetail)
async def get_skill(slug: str, _: CurrentPrincipal, db: Db) -> SkillDetail:
    return SkillDetail.build(await skills.get_skill(db, slug))
