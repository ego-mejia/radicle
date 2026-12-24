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

from radicle.docket.db.models import NotebookEntry, User
from radicle.docket.services import ticket_fields
from radicle.docket.services.project_context import BRANCH_RE
from radicle.platform.errors import NotFound, ValidationFailed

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


@dataclass(frozen=True)
class NewEntry:
    text: str
    due_date: date | None = None
    links: tuple[str, ...] = ()
    tags: tuple[str, ...] = ()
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
