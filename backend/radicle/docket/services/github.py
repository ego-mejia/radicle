"""GitHub in a project (RAD-198, ADR 0067): connect a repo of its Context with a token that
only opens what it needs, and disconnect it. The reading itself is in `github_sync`."""

import re
from dataclasses import dataclass
from urllib.parse import urlsplit

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from radicle.docket.db.models import (
    GitHubConnection,
    Project,
    ProjectRepo,
    User,
)
from radicle.docket.services import github_api, github_sync
from radicle.docket.services.github_api import GitHubProblem, full_name, host
from radicle.docket.services.project_context import get_repo, list_repos
from radicle.platform import crypto
from radicle.platform.config import get_settings
from radicle.platform.errors import NotFound, ValidationFailed

TOKEN = re.compile(r"[A-Za-z0-9_]{20,255}")
LOCAL_HOSTS = {"localhost", "127.0.0.1", "::1"}


def is_local() -> bool:
    """GitHub can't call a Radicle that only this computer reaches, like the Mac app's."""
    return (urlsplit(get_settings().base_url).hostname or "localhost") in LOCAL_HOSTS


@dataclass(frozen=True)
class RepoView:
    repo: ProjectRepo
    full_name: str
    connection: GitHubConnection | None


async def connections(db: AsyncSession, project: Project) -> list[GitHubConnection]:
    query = select(GitHubConnection).join(ProjectRepo).where(ProjectRepo.project_id == project.id)
    return list(await db.scalars(query.order_by(ProjectRepo.position, ProjectRepo.name)))


async def repos(db: AsyncSession, project: Project) -> list[RepoView]:
    """The repos of the Context that live on GitHub, connected or not."""
    here = {c.repo_id: c for c in await connections(db, project)}
    return [
        RepoView(repo, name, here.get(repo.id))
        for repo in await list_repos(db, project)
        if (name := full_name(repo.url))
    ]


async def connection_of(db: AsyncSession, project: Project, repo_name: str) -> GitHubConnection:
    repo = await get_repo(db, project, repo_name)
    found = await db.scalar(select(GitHubConnection).where(GitHubConnection.repo_id == repo.id))
    if found is None:
        raise NotFound(
            f"{repo.name} is not connected to GitHub. A project admin connects it in the "
            "project's GitHub tab.",
            code="github_not_connected",
        )
    return found


async def connect(
    db: AsyncSession, project: Project, repo_name: str, token: str, user: User
) -> GitHubConnection:
    """Checks the token against the repo, keeps it encrypted and reads the repo once. On a repo
    already connected it changes only the token."""
    repo = await get_repo(db, project, repo_name)
    name = full_name(repo.url)
    if name is None:
        raise ValidationFailed(
            f"{repo.name} is not on {host()}. Change its URL in the project's Context to "
            f"https://{host()}/owner/repo.",
            code="github_other_host",
        )
    token = token.strip()
    if not TOKEN.fullmatch(token):
        raise ValidationFailed(
            "That is not a GitHub token. It starts with github_pat_ and has no spaces.",
            errors=[{"field": "token", "message": "invalid"}],
        )
    async with github_api.github(token, name) as gh:
        login, broad = await gh.owner_of_token()
        found = await gh.repo()
        for path in ("/issues", "/pulls", "/branches"):  # what every reading needs
            await gh.get(path, per_page=1)
    connection = await db.scalar(
        select(GitHubConnection).where(GitHubConnection.repo_id == repo.id)
    )
    if connection is not None and connection.github_id != found.id:
        # The Context points to another repo now: nothing kept is about this one.
        await disconnect(db, connection)
        connection = None
    if connection is None:
        connection = GitHubConnection(repo_id=repo.id, repo=repo, connected_by_id=user.id)
        db.add(connection)
    connection.github_id, connection.private = found.id, found.private
    connection.full_name = found.full_name
    connection.token_encrypted = crypto.encrypt(token)
    connection.login, connection.broad, connection.problem = login, broad, None
    await db.flush()
    await github_sync.sync(db, connection)
    return connection


async def disconnect(db: AsyncSession, connection: GitHubConnection) -> None:
    """Deletes the token, the issues and pull requests kept here and their links. Nothing
    changes on GitHub, and the repo stays in the Context."""
    await db.delete(connection)
    await db.flush()


async def sync_now(db: AsyncSession, connection: GitHubConnection) -> None:
    """Read it now; what goes wrong is told, and also kept with the connection."""
    await github_sync.sync(db, connection)
    if connection.problem:
        raise GitHubProblem(github_sync.PROBLEMS[connection.problem], code=connection.problem)
