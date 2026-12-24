"""Packages of skills (ADR 0066): everyone signed in sees them; an instance admin installs,
updates and removes them."""

from fastapi import APIRouter

from radicle.docket.api.schemas.skill_packs import (
    PackChanges,
    PackInstall,
    PackRemoved,
    PackUpdate,
    SkillPackDetail,
    SkillPackOut,
)
from radicle.docket.services import skill_packs
from radicle.platform.api.deps import CurrentPrincipal, Db, InstanceAdmin
from radicle.platform.services import audit

router = APIRouter(tags=["skills"])


@router.get("/skill-packs", response_model=list[SkillPackOut])
async def list_skill_packs(_: CurrentPrincipal, db: Db) -> list[SkillPackOut]:
    """The packages Radicle offers, with their review, and which ones are installed."""
    return [SkillPackOut.build(v) for v in await skill_packs.list_packs(db)]


@router.get("/skill-packs/{pack_id}", response_model=SkillPackDetail)
async def get_skill_pack(pack_id: str, _: CurrentPrincipal, db: Db) -> SkillPackDetail:
    return SkillPackDetail.build(await skill_packs.get_pack(db, pack_id))


@router.post("/skill-packs/{pack_id}/install", response_model=SkillPackDetail, status_code=201)
async def install_skill_pack(
    pack_id: str, body: PackInstall, admin: InstanceAdmin, db: Db
) -> SkillPackDetail:
    """Downloads it from GitHub at its reviewed commit. Installed by a person, its skills are
    approved; what the review marks high arrives turned off."""
    view = await skill_packs.install(db, admin, pack_id, body.skills)
    audit.record(
        db,
        admin,
        "skill_pack.install",
        target_type="skill_pack",
        target_id=pack_id,
        commit=view.pack.commit,
        skills=len(view.skills),
    )
    return SkillPackDetail.build(view)


@router.get("/skill-packs/{pack_id}/changes", response_model=PackChanges)
async def get_skill_pack_changes(pack_id: str, _: InstanceAdmin, db: Db) -> PackChanges:
    """Asks GitHub what the repository has now that the installed package doesn't."""
    return PackChanges.build(await skill_packs.changes(db, pack_id))


@router.post("/skill-packs/{pack_id}/update", response_model=PackChanges)
async def update_skill_pack(
    pack_id: str, body: PackUpdate, admin: InstanceAdmin, db: Db
) -> PackChanges:
    """Sends the changes to To approve. Agents keep the approved versions until then."""
    found = await skill_packs.update(db, admin, pack_id, body.commit)
    audit.record(
        db,
        admin,
        "skill_pack.update",
        target_type="skill_pack",
        target_id=pack_id,
        commit=found.commit,
        skills=len(found.skills),
    )
    return PackChanges.build(found)


@router.delete("/skill-packs/{pack_id}", response_model=PackRemoved)
async def uninstall_skill_pack(pack_id: str, admin: InstanceAdmin, db: Db) -> PackRemoved:
    """Removes the package's skills, their versions and who loads them."""
    gone = await skill_packs.uninstall(db, pack_id)
    audit.record(
        db,
        admin,
        "skill_pack.uninstall",
        target_type="skill_pack",
        target_id=pack_id,
        skills=len(gone),
    )
    return PackRemoved(skills=gone)
