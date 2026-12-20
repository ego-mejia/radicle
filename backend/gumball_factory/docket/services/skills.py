"""Skills: a folder of files with versions; agents load the newest approved (ADR 0049)."""

import re
from dataclasses import dataclass
from typing import Any

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from gumball_factory.docket.db.models import Project, Skill, SkillStatus, SkillVersion, User
from gumball_factory.platform.errors import Conflict, NotFound, ValidationFailed

_SLUG = re.compile(r"^[a-z0-9]+(-[a-z0-9]+)*$")
MAX_FILES = 50
MAX_BYTES = 500_000


@dataclass(frozen=True)
class SkillView:
    skill: Skill
    versions: list[SkillVersion]  # newest first

    @property
    def latest(self) -> SkillVersion | None:
        return self.versions[0] if self.versions else None

    @property
    def approved(self) -> SkillVersion | None:
        return next((v for v in self.versions if v.status is SkillStatus.approved), None)


def _invalid(message: str, field: str, code: str = "invalid_skill") -> ValidationFailed:
    return ValidationFailed(message, code=code, errors=[{"field": field, "message": message}])


def check_files(files: list[dict[str, Any]]) -> list[dict[str, str]]:
    """Relative paths, no duplicates, a SKILL.md, and a sane size."""
    out: list[dict[str, str]] = []
    seen: set[str] = set()
    for f in files:
        path = str(f.get("path", "")).strip().strip("/")
        parts = path.split("/")
        if not path or any(p in ("", ".", "..") for p in parts) or "\\" in path:
            raise _invalid(f"'{path}' is not a valid file path inside the skill.", "files")
        if path in seen:
            raise _invalid(f"{path} appears twice.", "files")
        seen.add(path)
        out.append({"path": path, "content": str(f.get("content", ""))})
    if "SKILL.md" not in seen:
        raise _invalid("A skill needs a SKILL.md at its root.", "files", "missing_skill_md")
    if len(out) > MAX_FILES or sum(len(f["content"]) for f in out) > MAX_BYTES:
        raise _invalid(f"Keep a skill under {MAX_FILES} files and {MAX_BYTES // 1000} KB.", "files")
    return sorted(out, key=lambda f: (f["path"] != "SKILL.md", f["path"]))


async def _versions(db: AsyncSession, skills: list[Skill]) -> dict[Any, list[SkillVersion]]:
    rows = await db.scalars(
        select(SkillVersion)
        .where(SkillVersion.skill_id.in_([s.id for s in skills]))
        .order_by(SkillVersion.number.desc())
    )
    out: dict[Any, list[SkillVersion]] = {s.id: [] for s in skills}
    for v in rows:
        out[v.skill_id].append(v)
    return out


async def list_skills(db: AsyncSession) -> list[SkillView]:
    skills = list(await db.scalars(select(Skill).order_by(func.lower(Skill.name))))
    versions = await _versions(db, skills)
    return [SkillView(s, versions[s.id]) for s in skills]


async def get_skill(db: AsyncSession, slug: str) -> SkillView:
    skill = await db.scalar(select(Skill).where(Skill.slug == slug))
    if skill is None:
        raise NotFound(f"No skill '{slug}'. GET /api/v1/skills lists them.", code="skill_not_found")
    return SkillView(skill, (await _versions(db, [skill]))[skill.id])


async def _project(db: AsyncSession, key: str | None) -> Project | None:
    if not key:
        return None
    project = await db.scalar(select(Project).where(Project.key == key))
    if project is None:
        raise _invalid(f"No project {key}. Use a project key like RAD.", "project")
    return project


async def create_skill(
    db: AsyncSession,
    by: User,
    *,
    slug: str,
    name: str,
    description: str,
    when_to_use: str,
    project: str | None,
    files: list[dict[str, Any]],
) -> SkillView:
    slug = slug.strip().lower()
    if not _SLUG.match(slug) or len(slug) > 60:
        raise _invalid("Use lowercase letters, numbers and dashes, like import-jira.", "slug")
    if await db.scalar(select(Skill.id).where(Skill.slug == slug)):
        raise Conflict(f"There is already a skill '{slug}'.", code="duplicate_skill")
    if not name.strip():
        raise _invalid("Give the skill a name.", "name")
    proj = await _project(db, project)
    skill = Skill(
        slug=slug,
        name=name.strip()[:120],
        description=description.strip()[:1000],
        when_to_use=when_to_use.strip()[:1000],
        project_id=proj.id if proj else None,
        created_by_id=by.id,
    )
    db.add(skill)
    await db.flush()
    await db.refresh(skill, ["project", "created_by"])
    version = await _add_version(db, skill, by, files, "")
    return SkillView(skill, [version])


async def _add_version(
    db: AsyncSession, skill: Skill, by: User, files: list[dict[str, Any]], note: str
) -> SkillVersion:
    last = await db.scalar(
        select(func.max(SkillVersion.number)).where(SkillVersion.skill_id == skill.id)
    )
    version = SkillVersion(
        skill_id=skill.id,
        number=(last or 0) + 1,
        files=check_files(files),
        note=note.strip()[:200],
        status=SkillStatus.draft,
        created_by_id=by.id,
    )
    db.add(version)
    await db.flush()
    await db.refresh(version, ["created_by", "decided_by"])
    return version
