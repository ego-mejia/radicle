"""Skills (ADR 0049): everyone signed in reads them, drafts versions and sends them to
review; only a person who administers the instance approves or rejects a version."""

from fastapi import APIRouter

from radicle.docket.api.schemas.skills import (
    SkillAllowed,
    SkillCreate,
    SkillDetail,
    SkillDraft,
    SkillOut,
    SkillSubmit,
    SkillTestResult,
    SkillVersionDetail,
    SkillVersionOut,
)
from radicle.docket.services import agents, corrections, skills
from radicle.platform.api.deps import CurrentPrincipal, Db, InstanceAdmin
from radicle.platform.services import audit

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


@router.get("/skills/{slug}/versions/{number}", response_model=SkillVersionDetail)
async def get_skill_version(
    slug: str, number: int, _: CurrentPrincipal, db: Db
) -> SkillVersionDetail:
    """One version with its files and its last test run."""
    view = await skills.get_skill(db, slug)
    return SkillVersionDetail.build(skills.get_version(view, number))


@router.post("/skills/{slug}/versions", response_model=SkillVersionDetail)
async def save_skill_draft(
    slug: str, body: SkillDraft, principal: CurrentPrincipal, db: Db
) -> SkillVersionDetail:
    """Save the files as a draft: the newest version if it is a draft, else a new one."""
    view = await skills.get_skill(db, slug)
    version = await skills.save_draft(
        db, view, principal.user, [f.model_dump() for f in body.files], body.note
    )
    audit.record(
        db,
        principal.user,
        "skill.draft",
        target_type="skill",
        target_id=slug,
        version=version.number,
    )
    return SkillVersionDetail.build(version)


@router.post("/skills/{slug}/versions/{number}/submit", response_model=SkillVersionOut)
async def submit_skill_version(
    slug: str, number: int, principal: CurrentPrincipal, db: Db, body: SkillSubmit | None = None
) -> SkillVersionOut:
    """Send a draft to To approve, with the corrections its rules come from if any."""
    view = await skills.get_skill(db, slug)
    version = await skills.submit(db, skills.get_version(view, number))
    if body and (body.corrections or body.left_out):
        await corrections.came_from(db, principal.user, version, body.corrections, body.left_out)
    audit.record(
        db, principal.user, "skill.submit", target_type="skill", target_id=slug, version=number
    )
    return SkillVersionOut.build(version)


async def _decide(
    slug: str, number: int, principal: CurrentPrincipal, db: Db, *, approve: bool
) -> SkillVersionOut:
    view = await skills.get_skill(db, slug)
    version = await skills.decide(
        db, skills.get_version(view, number), principal.user, approve=approve
    )
    action = "skill.approve" if approve else "skill.reject"
    audit.record(db, principal.user, action, target_type="skill", target_id=slug, version=number)
    return SkillVersionOut.build(version)


@router.post("/skills/{slug}/versions/{number}/approve", response_model=SkillVersionOut)
async def approve_skill_version(
    slug: str, number: int, principal: CurrentPrincipal, db: Db
) -> SkillVersionOut:
    """Agents load this version from now on. Only a person who administers the instance."""
    return await _decide(slug, number, principal, db, approve=True)


@router.post("/skills/{slug}/versions/{number}/reject", response_model=SkillVersionOut)
async def reject_skill_version(
    slug: str, number: int, principal: CurrentPrincipal, db: Db
) -> SkillVersionOut:
    return await _decide(slug, number, principal, db, approve=False)


@router.post("/skills/{slug}/versions/{number}/test-results", response_model=SkillVersionDetail)
async def record_skill_tests(
    slug: str, number: int, body: SkillTestResult, principal: CurrentPrincipal, db: Db
) -> SkillVersionDetail:
    """Save the result of running the skill's cases, sent by the user's Claude."""
    view = await skills.get_skill(db, slug)
    version = await skills.record_tests(
        db, skills.get_version(view, number), passed=body.passed, total=body.total, log=body.log
    )
    audit.record(
        db,
        principal.user,
        "skill.test",
        target_type="skill",
        target_id=slug,
        version=number,
        passed=body.passed,
        total=body.total,
    )
    return SkillVersionDetail.build(version)


async def _assign(slug: str, handle: str, admin: InstanceAdmin, db: Db, *, on: bool) -> SkillOut:
    view = await skills.get_skill(db, slug)
    agent = await agents.get_agent(db, handle)
    if await skills.assign(db, view, agent.user, on=on):
        action, to = "skill.assign" if on else "skill.unassign", agent.user.handle
        audit.record(db, admin, action, target_type="skill", target_id=view.skill.slug, agent=to)
    return SkillOut.build(await skills.get_skill(db, slug))


@router.put("/skills/{slug}/agents/{handle}", response_model=SkillOut)
async def assign_skill(slug: str, handle: str, admin: InstanceAdmin, db: Db) -> SkillOut:
    """The agent loads the skill's newest approved version. Instance admins only."""
    return await _assign(slug, handle, admin, db, on=True)


@router.delete("/skills/{slug}/agents/{handle}", response_model=SkillOut)
async def unassign_skill(slug: str, handle: str, admin: InstanceAdmin, db: Db) -> SkillOut:
    return await _assign(slug, handle, admin, db, on=False)


@router.put("/skills/{slug}/allowed", response_model=SkillOut)
async def allow_skill(slug: str, body: SkillAllowed, admin: InstanceAdmin, db: Db) -> SkillOut:
    """Turn a skill on or off for every agent, without changing who has it assigned."""
    await skills.allow(db, await skills.get_skill(db, slug), on=body.allowed)
    action = "skill.allow" if body.allowed else "skill.disallow"
    audit.record(db, admin, action, target_type="skill", target_id=slug)
    return SkillOut.build(await skills.get_skill(db, slug))
