"""GitHub in a project (RAD-198, ADR 0067): connect a repo of its Context with a token that
only opens what it needs, see its issues and pull requests, and disconnect it. The reading
itself is in `github_sync`, and what a ticket does with them in `github_links`."""

import hashlib
import hmac
import re
import secrets
import uuid
from collections import defaultdict
from collections.abc import Sequence
from dataclasses import dataclass, field
from urllib.parse import urlsplit

from sqlalchemy import func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from radicle.docket.db.models import (
    GitHubConnection,
    GitHubItem,
    GitHubKind,
    GitHubLink,
    GitHubState,
    Project,
    ProjectRepo,
    Ticket,
    User,
)
from radicle.docket.services import github_api, github_sync, search
from radicle.docket.services.github_api import GitHubProblem, full_name, host
from radicle.docket.services.project_context import get_repo, list_repos
from radicle.platform import crypto
from radicle.platform.config import get_settings
from radicle.platform.errors import NotFound, Unauthorized, ValidationFailed

TOKEN = re.compile(r"[A-Za-z0-9_]{20,255}")
LOCAL_HOSTS = {"localhost", "127.0.0.1", "::1"}


def is_local() -> bool:
    """GitHub can't call a Radicle that only this computer reaches, like the Mac app's."""
    return (urlsplit(get_settings().base_url).hostname or "localhost") in LOCAL_HOSTS


def webhook_url(connection: GitHubConnection) -> str | None:
    if is_local():
        return None
    return f"{get_settings().base_url.rstrip('/')}/api/v1/hooks/github/{connection.id}"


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


async def new_webhook_secret(db: AsyncSession, connection: GitHubConnection) -> tuple[str, str]:
    """The URL and the secret to paste in the repo's webhooks; the secret is shown this once."""
    url = webhook_url(connection)
    if url is None:
        raise ValidationFailed(
            "GitHub can't reach this Radicle, which only answers on this computer. It reads "
            "GitHub every two minutes instead.",
            code="github_webhook_local",
        )
    secret = secrets.token_urlsafe(32)
    connection.webhook_secret_encrypted = crypto.encrypt(secret)
    await db.flush()
    return url, secret


async def receive_webhook(
    db: AsyncSession, connection_id: uuid.UUID, signature: str, body: bytes
) -> None:
    """GitHub says something changed: check that it is GitHub and read the repo. What the call
    says is not used, so a forged one could only cause a reading."""
    connection = await db.get(GitHubConnection, connection_id)
    sealed = connection.webhook_secret_encrypted if connection else None
    secret = crypto.decrypt(sealed) if sealed else secrets.token_urlsafe(32)
    expected = "sha256=" + hmac.new(secret.encode(), body, hashlib.sha256).hexdigest()
    if connection is None or not hmac.compare_digest(expected, signature):
        raise Unauthorized("The signature doesn't match this webhook's secret.")
    await github_sync.enqueue(db, connection)


# --- what there is -------------------------------------------------------------------------


@dataclass
class ItemView:
    item: GitHubItem
    repo: str
    # With their key, only the ones the reader can see. One moved to another project keeps it.
    tickets: list[tuple[str, Ticket]] = field(default_factory=list)


@dataclass(frozen=True)
class ItemFilter:
    repo: str | None = None
    kind: GitHubKind | None = None
    state: GitHubState | None = None
    linked: bool | None = None
    text: str = ""


async def with_tickets(db: AsyncSession, user: User, items: Sequence[GitHubItem]) -> list[ItemView]:
    """Each with its repo and the tickets it is linked to that this person can see."""
    links: dict[uuid.UUID, list[tuple[str, Ticket]]] = defaultdict(list)
    query = (
        search.base_query(user)
        .add_columns(GitHubLink.item_id, Project.key)
        .join(GitHubLink, GitHubLink.ticket_id == Ticket.id)
        .where(GitHubLink.item_id.in_([i.id for i in items]))
        .order_by(Project.key, Ticket.number)
    )
    for ticket, item_id, key in (await db.execute(query)).unique():
        links[item_id].append((f"{key}-{ticket.number}", ticket))
    return [ItemView(i, i.connection.repo.name, links[i.id]) for i in items]


async def list_items(
    db: AsyncSession,
    user: User,
    project: Project,
    wanted: ItemFilter,
    *,
    limit: int = 50,
    offset: int = 0,
) -> tuple[list[ItemView], bool]:
    """The issues and pull requests of the project's repos, the last to change first, and
    whether there are more."""
    query = (
        select(GitHubItem)
        .join(GitHubConnection, GitHubConnection.id == GitHubItem.connection_id)
        .join(ProjectRepo, ProjectRepo.id == GitHubConnection.repo_id)
        .where(ProjectRepo.project_id == project.id)
    )
    if wanted.repo:
        connection = await connection_of(db, project, wanted.repo)
        query = query.where(GitHubItem.connection_id == connection.id)
    if wanted.kind:
        query = query.where(GitHubItem.kind == wanted.kind)
    if wanted.state:
        query = query.where(GitHubItem.state == wanted.state)
    if wanted.linked is not None:
        # By what this person sees: a link to a ticket they can't see must not show.
        linked = (
            search.base_query(user)
            .join(GitHubLink, GitHubLink.ticket_id == Ticket.id)
            .where(GitHubLink.item_id == GitHubItem.id)
            .correlate(GitHubItem)
            .exists()
        )
        query = query.where(linked if wanted.linked else ~linked)
    if text := wanted.text.strip().lstrip("#"):
        named = func.lower(GitHubItem.title).contains(text.lower(), autoescape=True)
        same = GitHubItem.number == int(text) if text.isdecimal() and len(text) < 10 else None
        query = query.where(named if same is None else or_(named, same))
    order = (GitHubItem.changed_at.desc(), GitHubItem.id)
    found = list(await db.scalars(query.order_by(*order).offset(offset).limit(limit + 1)))
    return await with_tickets(db, user, found[:limit]), len(found) > limit


async def sync_now(db: AsyncSession, connection: GitHubConnection) -> None:
    """Read it now; what goes wrong is told, and also kept with the connection."""
    await github_sync.sync(db, connection)
    if connection.problem:
        raise GitHubProblem(github_sync.PROBLEMS[connection.problem], code=connection.problem)
