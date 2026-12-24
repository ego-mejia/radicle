"""The developer's notebook (RAD-166): your own pending and closed entries. Nobody else
reads or writes them; another person's entry answers 404."""

import uuid
from typing import Literal

from fastapi import APIRouter, Query
from sqlalchemy.ext.asyncio import AsyncSession

from radicle.docket.api.schemas.notebook import (
    NotebookCounts,
    NotebookPageOut,
    NoteOut,
    NotesCreate,
    NotesOut,
)
from radicle.docket.db.models import NotebookEntry, User
from radicle.docket.services import notebook
from radicle.platform.api.deps import CurrentPrincipal, Db
from radicle.platform.api.pagination import DEFAULT_LIMIT, Limit
from radicle.platform.errors import ValidationFailed

router = APIRouter(prefix="/me/notebook", tags=["notebook"])
FIELDS = "id text due_date links tags branch source started_at closed_at created_at updated_at"


async def entries_out(db: AsyncSession, user: User, rows: list[NotebookEntry]) -> list[NoteOut]:
    return [NoteOut(**{f: getattr(e, f) for f in FIELDS.split()}) for e in rows]


async def entry_out(db: AsyncSession, user: User, entry: NotebookEntry) -> NoteOut:
    return (await entries_out(db, user, [entry]))[0]


def _offset(cursor: str | None) -> int:
    if not cursor:
        return 0
    if not cursor.isdigit():
        raise ValidationFailed(
            "Invalid cursor. Use the next_cursor value from the previous page.",
            errors=[{"field": "cursor", "message": "invalid"}],
        )
    return int(cursor)


@router.get("", response_model=NotebookPageOut)
async def list_notebook(
    principal: CurrentPrincipal,
    db: Db,
    page: Literal["pending", "closed"] = Query(default="pending"),
    order: Literal["due", "added"] = Query(default="due", description="Pending only"),
    limit: Limit = DEFAULT_LIMIT,
    cursor: str | None = None,
) -> NotebookPageOut:
    """One page of your notebook: pending by due date (started first) or as you wrote them;
    closed newest first. Keep reading with `next_cursor`."""
    user, offset = principal.user, _offset(cursor)
    rows = await notebook.list_entries(db, user, page, order, offset=offset, limit=limit + 1)
    more = len(rows) > limit
    counts = await notebook.counts(db, user)
    return NotebookPageOut(
        items=await entries_out(db, user, rows[:limit]),
        next_cursor=str(offset + limit) if more else None,
        counts=NotebookCounts(**counts),
    )


@router.post("", response_model=NotesOut, status_code=201)
async def add_entries(body: NotesCreate, principal: CurrentPrincipal, db: Db) -> NotesOut:
    """Add up to 20 entries at once to your Pending page; all or none are saved."""
    specs = [
        notebook.NewEntry(
            **e.model_dump(exclude={"links", "tags"}), links=tuple(e.links), tags=tuple(e.tags)
        )
        for e in body.entries
    ]
    rows = await notebook.create_entries(db, principal.user, specs)
    return NotesOut(items=await entries_out(db, principal.user, rows))


@router.get("/{entry_id}", response_model=NoteOut)
async def get_entry(entry_id: uuid.UUID, principal: CurrentPrincipal, db: Db) -> NoteOut:
    entry = await notebook.get_entry(db, principal.user, entry_id)
    return await entry_out(db, principal.user, entry)
