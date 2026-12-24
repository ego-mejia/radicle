"""Skills: a folder of files with versions; agents load the newest approved (ADR 0049)."""

import re
from dataclasses import dataclass, field
from typing import Any

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from radicle.docket.db.models import (
    Project,
    Skill,
    SkillAssignment,
    SkillStatus,
    SkillVersion,
    User,
    UserKind,
    utcnow,
)
from radicle.platform.errors import Conflict, Forbidden, NotFound, ValidationFailed

_SLUG = re.compile(r"^[a-z0-9]+(-[a-z0-9]+)*$")
MAX_FILES = 50
MAX_BYTES = 500_000


@dataclass(frozen=True)
class SkillView:
    skill: Skill
    versions: list[SkillVersion]  # newest first
    agents: list[str] = field(default_factory=list)  # handles that load it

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


async def _agents(db: AsyncSession, skills: list[Skill]) -> dict[Any, list[str]]:
    rows = await db.execute(
        select(SkillAssignment.skill_id, User.handle)
        .join(User, User.id == SkillAssignment.agent_id)
        .where(SkillAssignment.skill_id.in_([s.id for s in skills]))
        .order_by(User.handle)
    )
    out: dict[Any, list[str]] = {s.id: [] for s in skills}
    for skill_id, handle in rows:
        out[skill_id].append(handle)
    return out


async def list_skills(db: AsyncSession) -> list[SkillView]:
    skills = list(await db.scalars(select(Skill).order_by(func.lower(Skill.name))))
    versions, agents = await _versions(db, skills), await _agents(db, skills)
    return [SkillView(s, versions[s.id], agents[s.id]) for s in skills]


async def get_skill(db: AsyncSession, slug: str) -> SkillView:
    skill = await db.scalar(select(Skill).where(Skill.slug == slug))
    if skill is None:
        raise NotFound(f"No skill '{slug}'. GET /api/v1/skills lists them.", code="skill_not_found")
    versions, agents = await _versions(db, [skill]), await _agents(db, [skill])
    return SkillView(skill, versions[skill.id], agents[skill.id])


def get_version(view: SkillView, number: int) -> SkillVersion:
    version = next((v for v in view.versions if v.number == number), None)
    if version is None:
        raise NotFound(
            f"Skill '{view.skill.slug}' has no v{number}.", code="skill_version_not_found"
        )
    return version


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


async def save_draft(
    db: AsyncSession, view: SkillView, by: User, files: list[dict[str, Any]], note: str
) -> SkillVersion:
    """Edit the newest version while it is a draft; otherwise start a new draft."""
    latest = view.latest
    if latest is not None and latest.status is SkillStatus.draft:
        latest.files = check_files(files)
        latest.note = note.strip()[:200] or latest.note
        latest.tests_passed = latest.tests_total = None
        latest.test_log = latest.tested_at = None
        await db.flush()
        return latest
    return await _add_version(db, view.skill, by, files, note)


async def propose_files(
    db: AsyncSession, view: SkillView, by: User, files: list[dict[str, Any]], note: str
) -> SkillVersion:
    """Files straight to To approve (the .radicle import, ADR 0054): they replace the newest
    version while it is a draft or in review, else they start a new version in review."""
    latest = view.latest
    if latest is None or latest.status not in (SkillStatus.draft, SkillStatus.in_review):
        latest = await _add_version(db, view.skill, by, files, note)
    else:
        latest.files = check_files(files)
        latest.note = note.strip()[:200] or latest.note
        latest.tests_passed = latest.tests_total = None
        latest.test_log = latest.tested_at = None
    latest.status = SkillStatus.in_review
    await db.flush()
    return latest


async def propose_commit(
    db: AsyncSession, view: SkillView, by: User, files: list[dict[str, Any]], commit: str
) -> SkillVersion:
    """A package's files at one commit, to To approve (ADR 0066). They replace an earlier commit
    that still waits, never a draft someone is writing."""
    latest = view.latest
    if latest is None or latest.commit is None or latest.status is not SkillStatus.in_review:
        latest = await _add_version(db, view.skill, by, files, "")
    else:
        latest.files = check_files(files)
        latest.tests_passed = latest.tests_total = None
        latest.test_log = latest.tested_at = None
    latest.commit, latest.note = commit, f"commit {commit[:7]}"
    latest.status = SkillStatus.in_review
    await db.flush()
    return latest


async def submit(db: AsyncSession, version: SkillVersion) -> SkillVersion:
    """Send a draft to To approve. Agents load it only once a person approves it."""
    if version.status is not SkillStatus.draft:
        raise Conflict(
            f"v{version.number} is {version.status.value}; only a draft goes to review.",
            code="skill_not_draft",
        )
    version.status = SkillStatus.in_review
    await db.flush()
    return version


async def decide(
    db: AsyncSession, version: SkillVersion, by: User, *, approve: bool
) -> SkillVersion:
    if by.kind is not UserKind.human or not by.is_instance_admin:
        raise Forbidden(
            "Only a person who administers the instance approves or rejects a skill.",
            code="skill_decision_forbidden",
        )
    if version.status is not SkillStatus.in_review:
        raise Conflict(
            f"v{version.number} is {version.status.value}; only a version in review is decided.",
            code="skill_not_in_review",
        )
    version.status = SkillStatus.approved if approve else SkillStatus.rejected
    version.decided_by_id = by.id
    version.decided_at = utcnow()
    await db.flush()
    await db.refresh(version, ["decided_by"])
    return version


async def record_tests(
    db: AsyncSession, version: SkillVersion, *, passed: int, total: int, log: str
) -> SkillVersion:
    """The result the user's Claude sends after running the cases (ADR 0047 D6)."""
    if total < 0 or not 0 <= passed <= total:
        raise _invalid("passed must be between 0 and total.", "passed")
    version.tests_passed, version.tests_total = passed, total
    version.test_log = log[:20_000]
    version.tested_at = utcnow()
    await db.flush()
    return version


async def allow(db: AsyncSession, view: SkillView, *, on: bool) -> None:
    """Off, no agent loads the skill; who had it assigned keeps it for when it is back on."""
    view.skill.allowed = on
    await db.flush()


async def assign(db: AsyncSession, view: SkillView, agent: User, *, on: bool) -> bool:
    """Give the skill to an agent, or take it away, and say whether anything changed. Only
    agents load skills."""
    if agent.kind is not UserKind.agent:
        raise _invalid(f"@{agent.handle} is not an agent; only agents load skills.", "agent")
    row = await db.get(SkillAssignment, (view.skill.id, agent.id))
    if on and row is None:
        db.add(SkillAssignment(skill_id=view.skill.id, agent_id=agent.id))
    elif not on and row is not None:
        await db.delete(row)
    await db.flush()
    return on != (row is not None)
