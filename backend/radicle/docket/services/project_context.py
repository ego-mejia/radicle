"""A project's Context: the repos where its code lives and what an agent reads first.

Only metadata, never credentials; reading the code is the agent's job (RAD-205). A repo on
GitHub can also be connected, with its own token (services/github.py, ADR 0067)."""

import re
import uuid
from collections.abc import Sequence
from dataclasses import dataclass

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from radicle.docket.db.models import Project, ProjectRepo
from radicle.docket.services.projects import normalize_name
from radicle.platform.errors import Conflict, NotFound, ValidationFailed

NAME_MAX = 80
REPOS_MAX = 50

# https://host/owner/repo, ssh://git@host/owner/repo or git@host:owner/repo.
URL_RE = re.compile(r"(https?|ssh)://[^\s/]+/\S{1,450}|[\w.-]+@[\w.-]+:\S{1,450}")
CREDENTIALS_RE = re.compile(r"https?://[^/\s]*@")
# A git branch: no leading dash or slash, no "..".
BRANCH_RE = re.compile(r"(?![-/])(?!.*\.\.)[A-Za-z0-9._/-]{1,200}")
LOCAL_PATH_RE = re.compile(r"[/~][^\n]{0,499}")
# A file inside the repo: relative, with no ".." segment.
READ_RE = re.compile(r"(?![/~])(?!(.*/)?\.\.(/|$))[^\n]{1,300}")


def _check(pattern: re.Pattern[str], value: str, field: str, hint: str) -> str:
    value = value.strip()
    if not pattern.fullmatch(value):
        raise ValidationFailed(
            f"Invalid {field.replace('_', ' ')} '{value[:80]}'. {hint}",
            errors=[{"field": field, "message": "invalid"}],
        )
    return value


def _url(value: str) -> str:
    if CREDENTIALS_RE.match(value.strip()):
        raise ValidationFailed(
            "Remove the user or token from the URL. Radicle keeps where the repo lives, "
            "never credentials.",
            errors=[{"field": "url", "message": "has credentials"}],
        )
    hint = "Use https://github.com/owner/repo or git@github.com:owner/repo.git."
    return _check(URL_RE, value, "url", hint)


def _branch(value: str) -> str:
    return _check(BRANCH_RE, value, "default_branch", "Use a branch name like main or develop.")


def _local_path(value: str | None) -> str | None:
    if value is None or not value.strip():
        return None
    return _check(LOCAL_PATH_RE, value, "local_path", "Use an absolute path, like ~/code/app.")


def _reads(values: Sequence[str]) -> list[str]:
    hint = "List paths inside the repo, like CLAUDE.md or docs/architecture.md."
    return list(dict.fromkeys(_check(READ_RE, v, "reads", hint) for v in values))


async def list_repos(db: AsyncSession, project: Project) -> list[ProjectRepo]:
    query = select(ProjectRepo).where(ProjectRepo.project_id == project.id)
    return list(await db.scalars(query.order_by(ProjectRepo.position, ProjectRepo.name)))


async def get_repo(db: AsyncSession, project: Project, name: str) -> ProjectRepo:
    """By name (any case) or id."""
    value = name.strip()
    try:
        condition = ProjectRepo.id == uuid.UUID(value)
    except ValueError:
        condition = func.lower(ProjectRepo.name) == value.lower()
    repo = await db.scalar(
        select(ProjectRepo).where(ProjectRepo.project_id == project.id, condition)
    )
    if repo is None:
        raise NotFound(f"Repo '{name}' is not linked to {project.key}.", code="repo_not_found")
    return repo


async def _free_name(db: AsyncSession, project: Project, value: str) -> str:
    name = normalize_name(value, limit=NAME_MAX)
    taken = await db.scalar(
        select(ProjectRepo.id).where(
            ProjectRepo.project_id == project.id, func.lower(ProjectRepo.name) == name.lower()
        )
    )
    if taken:
        raise Conflict(
            f"Repo '{name}' is already linked to {project.key}. Pick another name.",
            code="duplicate_name",
            errors=[{"field": "name", "message": "already exists"}],
        )
    return name


@dataclass(frozen=True)
class NewRepo:
    name: str
    url: str
    default_branch: str = "main"
    local_path: str | None = None
    note: str = ""
    reads: tuple[str, ...] = ()


async def create_repo(db: AsyncSession, project: Project, spec: NewRepo) -> ProjectRepo:
    name = await _free_name(db, project, spec.name)
    query = select(func.count(), func.max(ProjectRepo.position))
    count, last = (await db.execute(query.where(ProjectRepo.project_id == project.id))).one()
    if count >= REPOS_MAX:
        raise ValidationFailed(
            f"{project.key} already links {REPOS_MAX} repos. Remove one before adding another."
        )
    repo = ProjectRepo(
        project_id=project.id,
        name=name,
        url=_url(spec.url),
        default_branch=_branch(spec.default_branch),
        local_path=_local_path(spec.local_path),
        note=spec.note.strip(),
        reads=_reads(spec.reads),
        position=0 if last is None else last + 1,
    )
    db.add(repo)
    await db.flush()
    return repo


@dataclass(frozen=True)
class RepoChanges:
    """Fields left as None stay as they are; `clear_local_path` empties the local path."""

    name: str | None = None
    url: str | None = None
    default_branch: str | None = None
    local_path: str | None = None
    clear_local_path: bool = False
    note: str | None = None
    reads: tuple[str, ...] | None = None
    position: int | None = None


async def update_repo(
    db: AsyncSession, project: Project, repo: ProjectRepo, ch: RepoChanges
) -> ProjectRepo:
    if ch.name is not None:
        name = normalize_name(ch.name, limit=NAME_MAX)
        same = name.lower() == repo.name.lower()  # a new case of the same name is no clash
        repo.name = name if same else await _free_name(db, project, name)
    if ch.url is not None:
        repo.url = _url(ch.url)
    if ch.default_branch is not None:
        repo.default_branch = _branch(ch.default_branch)
    if ch.clear_local_path or ch.local_path is not None:
        repo.local_path = _local_path(ch.local_path)
    if ch.note is not None:
        repo.note = ch.note.strip()
    if ch.reads is not None:
        repo.reads = _reads(ch.reads)
    if ch.position is not None:
        repo.position = ch.position
    await db.flush()
    return repo


async def remove_repo(db: AsyncSession, repo: ProjectRepo) -> None:
    await db.delete(repo)
    await db.flush()


def snapshot(repo: ProjectRepo) -> dict[str, object]:
    """What the audit log keeps of a repo, before and after a change."""
    fields = ("name", "url", "default_branch", "local_path", "note", "reads")
    return {field: getattr(repo, field) for field in fields}
