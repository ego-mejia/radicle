"""The developer's notebook (RAD-166): per person, one page of pending items and one of
closed ones. Only its owner reads or writes it; another person's entry is a 404.

The chat that fills it is the owner's own Claude over MCP: Radicle never calls a model
(ADR 0052). Dates, links and tags come already parsed; this module only checks them."""

import re
import uuid
from collections.abc import Sequence
from dataclasses import dataclass
from datetime import date
from typing import Literal

from sqlalchemy import Select, func, select
from sqlalchemy.ext.asyncio import AsyncSession

from radicle.docket.core.permissions import visible_tickets_clause
from radicle.docket.db.models import (
    NotebookEntry,
    Project,
    Status,
    Ticket,
    TicketType,
    User,
    utcnow,
)
from radicle.docket.services import notebook_images, ticket_fields, tickets
from radicle.docket.services.access import project_access
from radicle.docket.services.project_context import BRANCH_RE
from radicle.platform.errors import Conflict, NotFound, ValidationFailed

TEXT_MAX = 2000
SOURCE_MAX = 4000
LINKS_MAX = 10
TAGS_MAX = 10
PER_CALL = 20
URL_RE = re.compile(r"https?://[^\s/]+\S{0,1990}")

Page = Literal["pending", "closed"]
Order = Literal["due", "added"]


def _invalid(field: str, detail: str) -> ValidationFailed:
    return ValidationFailed(detail, errors=[{"field": field, "message": "invalid"}])


def _text(value: str) -> str:
    text = value.strip()
    if not 1 <= len(text) <= TEXT_MAX:
        raise _invalid("text", f"Write the entry in 1 to {TEXT_MAX} characters.")
    return text


def _links(values: Sequence[str]) -> list[str]:
    links = list(dict.fromkeys(v.strip() for v in values if v.strip()))
    for link in links:
        if not URL_RE.fullmatch(link):
            raise _invalid("links", f"'{link[:80]}' is not a link. Use https://...")
    if len(links) > LINKS_MAX:
        raise _invalid("links", f"An entry takes at most {LINKS_MAX} links.")
    return links


def _tags(values: Sequence[str]) -> list[str]:
    tags = ticket_fields.normalize_tags(list(values))
    if len(tags) > TAGS_MAX:
        raise _invalid("tags", f"An entry takes at most {TAGS_MAX} tags.")
    return tags


def _branch(value: str | None) -> str | None:
    branch = (value or "").strip() or None
    if branch is not None and not BRANCH_RE.fullmatch(branch):
        raise _invalid("branch", f"'{branch[:80]}' is not a branch name, like fix/login-error.")
    return branch


def _source(value: str | None) -> str | None:
    source = (value or "").strip() or None
    if source is not None and len(source) > SOURCE_MAX:
        raise _invalid("source", f"Keep what was said in the chat under {SOURCE_MAX} characters.")
    return source


async def _ticket_id(db: AsyncSession, user: User, key: str | None) -> uuid.UUID | None:
    """The ticket to link, if the owner may see it (the same 404 as anywhere else)."""
    if key is None or not key.strip():
        return None
    _, ticket = await tickets.load_ticket(db, user, key)
    return ticket.id


@dataclass(frozen=True)
class NewEntry:
    text: str
    due_date: date | None = None
    links: tuple[str, ...] = ()
    tags: tuple[str, ...] = ()
    ticket: str | None = None
    branch: str | None = None
    source: str | None = None


async def create_entries(
    db: AsyncSession, user: User, specs: Sequence[NewEntry]
) -> list[NotebookEntry]:
    """Several at once, as the chat proposes them; all or none are saved."""
    if not 1 <= len(specs) <= PER_CALL:
        raise _invalid("entries", f"Send 1 to {PER_CALL} entries at a time.")
    made = [
        NotebookEntry(
            id=uuid.uuid4(),
            owner_id=user.id,
            text=_text(spec.text),
            due_date=spec.due_date,
            links=_links(spec.links),
            tags=_tags(spec.tags),
            ticket_id=await _ticket_id(db, user, spec.ticket),
            branch=_branch(spec.branch),
            source=_source(spec.source),
            images=[],
        )
        for spec in specs
    ]
    db.add_all(made)
    await db.flush()
    return made


async def get_entry(db: AsyncSession, user: User, entry_id: uuid.UUID) -> NotebookEntry:
    entry = await db.get(NotebookEntry, entry_id)
    if entry is None or entry.owner_id != user.id:
        raise NotFound(f"Entry {entry_id} is not in your notebook.", code="entry_not_found")
    return entry


def _page(user: User, page: Page) -> Select[NotebookEntry]:
    query = select(NotebookEntry).where(NotebookEntry.owner_id == user.id)
    if page == "closed":
        return query.where(NotebookEntry.closed_at.is_not(None))
    return query.where(NotebookEntry.closed_at.is_(None))


async def list_entries(
    db: AsyncSession, user: User, page: Page, order: Order, *, offset: int = 0, limit: int = 50
) -> list[NotebookEntry]:
    """Closed newest first; pending by due date with started ones on top, or as written."""
    query = _page(user, page)
    if page == "closed":
        query = query.order_by(NotebookEntry.closed_at.desc(), NotebookEntry.id)
    elif order == "due":
        query = query.order_by(
            NotebookEntry.started_at.is_(None),
            NotebookEntry.due_date.asc().nulls_last(),
            NotebookEntry.created_at.desc(),
            NotebookEntry.id,
        )
    else:
        query = query.order_by(NotebookEntry.created_at.desc(), NotebookEntry.id)
    return list(await db.scalars(query.offset(offset).limit(limit)))


async def counts(db: AsyncSession, user: User) -> dict[str, int]:
    closed = NotebookEntry.closed_at.is_not(None)
    rows = await db.execute(
        select(closed, func.count()).where(NotebookEntry.owner_id == user.id).group_by(closed)
    )
    found = {bool(is_closed): n for is_closed, n in rows}
    return {"pending": found.get(False, 0), "closed": found.get(True, 0)}


@dataclass(frozen=True)
class EntryChanges:
    """Fields left as None stay; the `clear_*` flags empty the optional ones."""

    text: str | None = None
    due_date: date | None = None
    clear_due_date: bool = False
    links: tuple[str, ...] | None = None
    tags: tuple[str, ...] | None = None
    ticket: str | None = None
    clear_ticket: bool = False
    branch: str | None = None
    clear_branch: bool = False


async def update_entry(
    db: AsyncSession, user: User, entry: NotebookEntry, ch: EntryChanges
) -> NotebookEntry:
    """Edit it, or postpone it with a new due date."""
    if ch.text is not None:
        entry.text = _text(ch.text)
    if ch.clear_due_date or ch.due_date is not None:
        entry.due_date = ch.due_date
    if ch.links is not None:
        entry.links = _links(ch.links)
    if ch.tags is not None:
        entry.tags = _tags(ch.tags)
    if ch.clear_ticket or ch.ticket is not None:
        entry.ticket_id = await _ticket_id(db, user, ch.ticket)
    if ch.clear_branch or ch.branch is not None:
        entry.branch = _branch(ch.branch)
    await db.flush()
    return entry


async def close_entry(db: AsyncSession, entry: NotebookEntry) -> NotebookEntry:
    """Validated: it moves to Closed with today's date. Closing twice keeps the first date."""
    if entry.closed_at is None:
        entry.closed_at = utcnow()
        await db.flush()
    return entry


async def reopen_entry(db: AsyncSession, entry: NotebookEntry) -> NotebookEntry:
    entry.closed_at = None
    await db.flush()
    return entry


async def delete_entry(db: AsyncSession, entry: NotebookEntry) -> None:
    await db.delete(entry)
    await db.flush()
    await notebook_images.remove_all(entry)


@dataclass(frozen=True)
class Start:
    """Where the ticket goes when the entry has none yet. No project: it is only marked
    in progress, at the top of the list."""

    project: str | None = None
    type: TicketType = TicketType.task
    area: str | None = None
    branch: str | None = None


def _new_ticket(entry: NotebookEntry, user: User, spec: Start) -> tickets.NewTicket:
    first = entry.text.splitlines()[0].strip()
    title = first if len(first) <= ticket_fields.TITLE_MAX else first[:254] + "…"
    text = entry.text if title != entry.text else ""
    links = "\n".join(f"- {link}" for link in entry.links)
    return tickets.NewTicket(
        type=spec.type,
        title=title,
        description_md="\n\n".join(part for part in (text, links) if part),
        area=spec.area,
        assignee=user.handle,
        due_date=entry.due_date,
        tags=list(entry.tags),
    )


async def start_entry(
    db: AsyncSession, user: User, entry: NotebookEntry, spec: Start
) -> NotebookEntry:
    """Empezar: it goes on top as in progress. With a project and no linked ticket, the
    ticket is created first, assigned to you, with the entry's text, date and links."""
    if entry.closed_at is not None:
        raise Conflict("This entry is already validated. Reopen it to start it.", code="closed")
    branch = _branch(spec.branch)
    if spec.project and entry.ticket_id is None:
        access = await project_access(
            db, user, spec.project, write=True, permission="ticket.create"
        )
        ticket = await tickets.create_ticket(db, access, _new_ticket(entry, user, spec))
        entry.ticket_id = ticket.id
    entry.branch = branch or entry.branch
    entry.started_at = entry.started_at or utcnow()
    await db.flush()
    return entry


@dataclass(frozen=True)
class LinkedTicket:
    key: str
    title: str
    status: str
    category: str


async def linked_tickets(
    db: AsyncSession, user: User, entries: Sequence[NotebookEntry]
) -> dict[uuid.UUID, LinkedTicket]:
    """The linked tickets the owner can still see. One that became restricted or was
    deleted after it was linked drops out, without a trace of its key or title."""
    ids = {e.ticket_id for e in entries if e.ticket_id is not None}
    if not ids:
        return {}
    rows = await db.execute(
        select(Ticket.id, Project.key, Ticket.number, Ticket.title, Status.name, Status.category)
        .join(Project, Project.id == Ticket.project_id)
        .join(Status, Status.id == Ticket.status_id)
        .where(Ticket.id.in_(ids), Ticket.deleted_at.is_(None), visible_tickets_clause(user))
    )
    return {
        tid: LinkedTicket(f"{key}-{number}", title, status, category.value)
        for tid, key, number, title, status, category in rows
    }
