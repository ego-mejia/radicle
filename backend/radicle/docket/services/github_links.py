"""What a ticket has on GitHub (RAD-198, ADR 0067): its issues and pull requests, linking and
unlinking them, and opening an issue from the ticket."""

from dataclasses import dataclass

from sqlalchemy import delete, func, select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.ext.asyncio import AsyncSession

from radicle.docket.db.models import (
    GitHubConnection,
    GitHubItem,
    GitHubLink,
    Project,
    ProjectRepo,
    Ticket,
    User,
)
from radicle.docket.services import github, github_api, github_sync
from radicle.docket.services.access import ProjectAccess
from radicle.platform import crypto
from radicle.platform.config import get_settings
from radicle.platform.errors import Conflict, NotFound, ValidationFailed

TITLE_MAX = 256  # GitHub's own limit
BODY_MAX = 60_000


@dataclass(frozen=True)
class TicketGitHub:
    items: list[github.ItemView]
    connections: list[GitHubConnection]
    # What an issue opened from the ticket would say; None when it can't have one.
    title: str | None
    body: str | None


def _key(project: Project, ticket: Ticket) -> str:
    return f"{project.key}-{ticket.number}"


def way_back(key: str) -> str:
    """A link when others can open it, only the key when this Radicle answers just on one
    computer."""
    if github.is_local():
        return f"Radicle: {key}"
    return f"Radicle: [{key}]({get_settings().base_url.rstrip('/')}/t/{key})"


def _draft(project: Project, ticket: Ticket) -> str:
    """The ticket's description and the way back to it."""
    parts = (ticket.description_md.strip()[:BODY_MAX], way_back(_key(project, ticket)))
    return "\n\n".join(x for x in parts if x)


async def of_ticket(db: AsyncSession, user: User, project: Project, ticket: Ticket) -> TicketGitHub:
    query = (
        select(GitHubItem)
        .join(GitHubLink, GitHubLink.item_id == GitHubItem.id)
        .where(GitHubLink.ticket_id == ticket.id)
        .order_by(GitHubItem.opened_at, GitHubItem.number)
    )
    items = await github.with_tickets(db, user, list(await db.scalars(query)))
    # What only a few can see here is not for GitHub.
    secret = ticket.security_level_id is not None
    return TicketGitHub(
        items=items,
        connections=await github.connections(db, project),
        title=None if secret else ticket.title[:TITLE_MAX],
        body=None if secret else _draft(project, ticket),
    )


async def _item(db: AsyncSession, project: Project, repo: str, number: int) -> GitHubItem:
    connection = await github.connection_of(db, project, repo)
    item = await db.scalar(
        select(GitHubItem).where(
            GitHubItem.connection_id == connection.id, GitHubItem.number == number
        )
    )
    if item is None:
        raise NotFound(
            f"Radicle doesn't have #{number} of {connection.full_name}. It keeps the open ones "
            "and what changed lately; comment on it on GitHub and it shows up here.",
            code="github_item_not_found",
        )
    return item


async def link(
    db: AsyncSession, access: ProjectAccess, ticket: Ticket, repo: str, number: int
) -> None:
    item = await _item(db, access.project, repo, number)
    values = {"ticket_id": ticket.id, "item_id": item.id, "created_by_id": access.user.id}
    await db.execute(insert(GitHubLink).values(values).on_conflict_do_nothing())


async def unlink(db: AsyncSession, ticket: Ticket, repo: str, number: int) -> None:
    """From what the ticket has, whose repo is another project's when the ticket was moved."""
    item = (
        select(GitHubItem.id)
        .join(GitHubConnection, GitHubConnection.id == GitHubItem.connection_id)
        .join(ProjectRepo, ProjectRepo.id == GitHubConnection.repo_id)
        .where(func.lower(ProjectRepo.name) == repo.lower(), GitHubItem.number == number)
    )
    await db.execute(
        delete(GitHubLink).where(GitHubLink.ticket_id == ticket.id, GitHubLink.item_id.in_(item))
    )


async def open_issue(
    db: AsyncSession,
    access: ProjectAccess,
    ticket: Ticket,
    *,
    repo: str,
    title: str | None = None,
    body: str | None = None,
) -> GitHubItem:
    """Opens an issue on GitHub, as the owner of the token, and links it to the ticket."""
    if ticket.security_level_id is not None:
        raise Conflict(
            f"{_key(access.project, ticket)} is restricted, so it can't go to GitHub, where "
            "others would read it.",
            code="github_restricted",
        )
    title = " ".join((ticket.title if title is None else title).split())
    if not title or len(title) > TITLE_MAX:
        raise ValidationFailed(
            f"The issue needs a title of up to {TITLE_MAX} characters.",
            errors=[{"field": "title", "message": "invalid"}],
        )
    text = _draft(access.project, ticket) if body is None else body.strip()
    connection = await github.connection_of(db, access.project, repo)
    # A reading at this moment would take the new issue for one of someone else.
    await db.refresh(connection, with_for_update={"of": GitHubConnection})
    token = crypto.decrypt(connection.token_encrypted)
    async with github_api.github(token, connection.full_name) as gh:
        raw = await gh.create_issue(title, text)
    item = await github_sync.save(db, connection, raw)
    values = {"ticket_id": ticket.id, "item_id": item.id, "created_by_id": access.user.id}
    await db.execute(insert(GitHubLink).values(values).on_conflict_do_nothing())
    return item
