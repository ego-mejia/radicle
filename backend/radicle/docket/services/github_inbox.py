"""A new issue on GitHub goes into the project's Inbox (RAD-198, ADR 0067), as what someone
outside sends with the public form: a draft that a person sorts, with its text escaped."""

from typing import Any

from sqlalchemy.ext.asyncio import AsyncSession

from radicle.docket.db.models import (
    Classification,
    GitHubConnection,
    GitHubItem,
    GitHubLink,
    Origin,
    Project,
    ProjectRole,
    TicketType,
    User,
)
from radicle.docket.services import tickets
from radicle.docket.services.access import ProjectAccess
from radicle.docket.services.public_form import INBOX_USER_ID, escape_markdown
from radicle.docket.services.ticket_fields import TITLE_MAX

BODY_MAX = 20_000


def _classification(raw: dict[str, Any]) -> Classification:
    labels = {str(x["name"]).lower() for x in raw.get("labels") or []}
    if any("bug" in name for name in labels):
        return Classification.complaint
    return Classification.idea if "enhancement" in labels else Classification.suggestion


async def receive(
    db: AsyncSession,
    project: Project,
    connection: GitHubConnection,
    item: GitHubItem,
    raw: dict[str, Any],
) -> None:
    sender = await db.get(User, INBOX_USER_ID)
    if sender is None:  # pragma: no cover - created by a migration
        return
    access = ProjectAccess(
        project=project,
        role=ProjectRole.member,
        user=sender,
        permissions=frozenset({"ticket.create"}),
    )
    text = escape_markdown((raw.get("body") or "").strip()[:BODY_MAX])
    source = f"[{connection.full_name}#{item.number}]({item.url})"
    ticket = await tickets.create_ticket(
        db,
        access,
        tickets.NewTicket(
            type=TicketType.draft,
            title=" ".join(item.title.split())[:TITLE_MAX] or f"#{item.number}",
            description_md=f"{text}\n\n{source}".strip(),
            classification=_classification(raw),
            origin=Origin.user,
            submitter_name=item.author,
        ),
    )
    db.add(GitHubLink(ticket_id=ticket.id, item_id=item.id))
    await db.flush()
