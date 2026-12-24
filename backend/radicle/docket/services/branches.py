"""What people and agents do with the branches of a project (RAD-171, ADR 0084): say which
ticket one is for, tell how the work goes before pushing it, and, on GitHub, bring a branch up
to date with its base or open its pull request."""

from collections.abc import Sequence
from dataclasses import dataclass

from sqlalchemy import select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.ext.asyncio import AsyncSession

from radicle.docket.db.models import (
    BranchState,
    GitHubConnection,
    GitHubItem,
    GitHubKind,
    GitHubLink,
    GitHubState,
    Project,
    ProjectRepo,
    RepoBranch,
    Ticket,
    User,
)
from radicle.docket.services import github, github_api, github_links, github_sync
from radicle.docket.services.access import ProjectAccess
from radicle.docket.services.github_api import GitHubProblem
from radicle.docket.services.project_context import BRANCH_RE, get_repo, list_repos
from radicle.platform import crypto
from radicle.platform.db.models.base import utcnow
from radicle.platform.errors import Conflict, NotFound, ValidationFailed

REPORT_MAX = 30


@dataclass(frozen=True)
class Report:
    """How a deliverable goes, in the words of who works on it."""

    branch: str
    title: str | None = None
    state: BranchState = BranchState.working
    base: str | None = None
    added: int | None = None
    removed: int | None = None


async def pick_repo(db: AsyncSession, project: Project, name: str | None) -> ProjectRepo:
    """By name, or the only one there is."""
    if name:
        return await get_repo(db, project, name)
    repos = await list_repos(db, project)
    if len(repos) == 1:
        return repos[0]
    if not repos:
        raise ValidationFailed(
            f"{project.key} has no repos. Add the one you work on to the project's Context, "
            "in the app or with add_repo.",
            code="no_repo",
        )
    names = ", ".join(r.name for r in repos)
    raise ValidationFailed(
        f"{project.key} has several repos. Say which one: {names}.",
        errors=[{"field": "repo", "message": "required"}],
    )


async def _row(db: AsyncSession, repo: ProjectRepo, branch: str) -> RepoBranch | None:
    query = select(RepoBranch).where(RepoBranch.repo_id == repo.id, RepoBranch.name == branch)
    return await db.scalar(query)


async def find(db: AsyncSession, repo: ProjectRepo, branch: str) -> RepoBranch:
    row = await _row(db, repo, branch.strip())
    if row is None:
        raise NotFound(
            f"Radicle doesn't know the branch '{branch}' of {repo.name}. Push it if the repo is "
            "connected to GitHub, or tell how it goes with report_branches.",
            code="branch_not_found",
        )
    return row


def _name(value: str, field: str) -> str:
    value = value.strip()
    if not BRANCH_RE.fullmatch(value):
        raise ValidationFailed(
            f"'{value[:80]}' is not a branch name. Use one like feat/pay-by-card.",
            errors=[{"field": field, "message": "invalid"}],
        )
    return value


async def report(
    db: AsyncSession, user: User, ticket: Ticket, repo: ProjectRepo, told: Sequence[Report]
) -> None:
    """Keeps what an agent says of the branches of its ticket. Once a branch is on GitHub, its
    base and its lines come from there."""
    for said in told:
        name = _name(said.branch, "branch")
        if name == repo.default_branch:
            raise ValidationFailed(
                f"{name} is the main branch of {repo.name}. Tell about the one you work on.",
                errors=[{"field": "branch", "message": "is the main branch"}],
            )
        base = _name(said.base, "base") if said.base else None
        row = await _row(db, repo, name)
        if row is None:
            row = RepoBranch(repo_id=repo.id, repo=repo, name=name)
            db.add(row)
        if not row.on_github:
            if row.sha is not None and said.state is not BranchState.merged:
                # One that was deleted on GitHub starts again.
                row.sha, row.merged_at, row.commits = None, None, []
                row.added = row.removed = row.ahead = row.behind = None
            row.base = base or row.base or repo.default_branch
            row.added = said.added if said.added is not None else row.added
            row.removed = said.removed if said.removed is not None else row.removed
        row.title = (said.title or "").strip() or row.title
        row.state = said.state
        row.ticket_id, row.linked_by_id = ticket.id, user.id
        row.reported_by, row.reported_by_id, row.reported_at = user, user.id, utcnow()
    await db.flush()


async def link(db: AsyncSession, user: User, row: RepoBranch, ticket: Ticket | None) -> None:
    """Says which ticket a branch is for, or that it is for none. Its open pull request goes
    along."""
    row.ticket_id, row.linked_by_id = ticket.id if ticket else None, user.id
    pull = await open_pull(db, row)
    if ticket is not None and pull is not None:
        await _link_item(db, user, ticket, pull)
    await db.flush()


async def _link_item(db: AsyncSession, user: User, ticket: Ticket, item: GitHubItem) -> None:
    values = {"ticket_id": ticket.id, "item_id": item.id, "created_by_id": user.id}
    await db.execute(insert(GitHubLink).values(values).on_conflict_do_nothing())


async def forget(db: AsyncSession, row: RepoBranch) -> None:
    """Drops what was said of a branch. One that is on GitHub stays, as GitHub tells it."""
    if not row.on_github:
        await db.delete(row)
    else:
        row.title = row.state = row.reported_by_id = row.reported_at = row.stage = None
        row.ticket_id = row.linked_by_id = None
    await db.flush()


# --- on GitHub -----------------------------------------------------------------------------


async def open_pull(db: AsyncSession, row: RepoBranch) -> GitHubItem | None:
    query = (
        select(GitHubItem)
        .join(GitHubConnection, GitHubConnection.id == GitHubItem.connection_id)
        .where(
            GitHubConnection.repo_id == row.repo_id,
            GitHubItem.kind == GitHubKind.pr,
            GitHubItem.state == GitHubState.open,
            GitHubItem.branch == row.name,
        )
    )
    return await db.scalar(query.limit(1))


def _only_reads(connection: GitHubConnection, exc: GitHubProblem) -> GitHubProblem:
    if exc.code != "github_access":
        return exc
    return GitHubProblem(
        f"The token of {connection.full_name} only reads. To do this from Radicle, a project "
        "admin changes it in the GitHub tab for one with Contents and Pull requests in read and "
        "write.",
        code="github_read_only",
    )


def _pushed(row: RepoBranch) -> None:
    if not row.on_github:
        raise Conflict(f"{row.name} is not on GitHub yet. Push it first.", code="branch_not_pushed")


async def update(db: AsyncSession, project: Project, row: RepoBranch) -> None:
    """Brings the new commits of its base with a merge, and reads the repo again."""
    connection = await github.connection_of(db, project, str(row.repo_id))
    _pushed(row)
    token = crypto.decrypt(connection.token_encrypted)
    async with github_api.github(token, connection.full_name) as gh:
        try:
            await gh.merge(into=row.name, branch=row.base or row.repo.default_branch)
        except GitHubProblem as exc:
            raise _only_reads(connection, exc) from None
    await github_sync.sync(db, connection)


@dataclass(frozen=True)
class PullDraft:
    title: str
    body: str


def draft(key: str | None, ticket: Ticket | None, row: RepoBranch) -> PullDraft:
    """What a pull request would say: its ticket, its commits and the way back. A ticket that
    only a few can see is not for GitHub."""
    commits = [c["message"] for c in reversed(row.commits)]
    if ticket is not None and key is not None and ticket.security_level_id is None:
        suffix = f" ({key})"
        title = ticket.title[: github_links.TITLE_MAX - len(suffix)] + suffix
        back = [github_links.way_back(key)]
    else:
        title, back = commits[0] if len(commits) == 1 else row.name, []
    more = (row.ahead or 0) - len(commits)
    lines = ([f"- … (+{more})"] if more > 0 else []) + [f"- {c}" for c in commits]
    return PullDraft(title, "\n\n".join(x for x in ("\n".join(lines), *back) if x))


async def create_pull(
    db: AsyncSession,
    access: ProjectAccess,
    row: RepoBranch,
    ticket: Ticket | None,
    *,
    title: str | None = None,
    body: str | None = None,
    base: str | None = None,
    as_draft: bool = False,
) -> GitHubItem:
    """Opens the pull request of a branch, as the owner of the token, and links it."""
    project = access.project
    connection = await github.connection_of(db, project, str(row.repo_id))
    _pushed(row)
    if (here := await open_pull(db, row)) is not None:
        raise Conflict(f"{row.name} already has a pull request: #{here.number}.", code="pull_open")
    key = f"{project.key}-{ticket.number}" if ticket else None
    text = draft(key, ticket, row)
    title = " ".join((text.title if title is None else title).split())
    if not title or len(title) > github_links.TITLE_MAX:
        raise ValidationFailed(
            f"The pull request needs a title of up to {github_links.TITLE_MAX} characters.",
            errors=[{"field": "title", "message": "invalid"}],
        )
    await db.refresh(connection, with_for_update={"of": GitHubConnection})
    token = crypto.decrypt(connection.token_encrypted)
    async with github_api.github(token, connection.full_name) as gh:
        try:
            raw = await gh.create_pull(
                title=title,
                body=text.body if body is None else body.strip(),
                head=row.name,
                base=_name(base, "base") if base else (row.base or row.repo.default_branch),
                draft=as_draft,
            )
        except GitHubProblem as exc:
            raise _only_reads(connection, exc) from None
    item = await github_sync.save(db, connection, raw | {"pull_request": {}}, raw)
    if ticket is not None:
        await _link_item(db, access.user, ticket, item)
    return item
