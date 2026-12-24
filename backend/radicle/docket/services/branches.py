"""What people and agents do with the branches of a project (RAD-171, ADR 0084): say which
ticket one is for and tell how the work goes before pushing it."""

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
from radicle.docket.services.project_context import BRANCH_RE, get_repo, list_repos
from radicle.platform.db.models.base import utcnow
from radicle.platform.errors import NotFound, ValidationFailed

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
