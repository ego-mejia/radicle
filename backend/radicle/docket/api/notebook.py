"""The developer's notebook (RAD-166): your own pending and closed entries. Nobody else
reads or writes them; another person's entry answers 404."""

import uuid
from dataclasses import asdict
from typing import Annotated, Any, Literal

from fastapi import APIRouter, File, Query, Response, UploadFile
from fastapi.responses import RedirectResponse
from sqlalchemy.ext.asyncio import AsyncSession

from radicle.docket.api.schemas.notebook import (
    NotebookCounts,
    NotebookDayOut,
    NotebookPageOut,
    NotebookSummaryOut,
    NoteImageOut,
    NoteOut,
    NotePatch,
    NotesCreate,
    NotesOut,
    NoteStart,
    NoteTicketOut,
)
from radicle.docket.db.models import NotebookEntry, TicketType, User
from radicle.docket.services import attachments, notebook, notebook_images, notebook_summary
from radicle.platform.api.deps import CurrentPrincipal, Db
from radicle.platform.api.pagination import DEFAULT_LIMIT, Limit
from radicle.platform.errors import ValidationFailed
from radicle.platform.storage import get_storage

router = APIRouter(prefix="/me/notebook", tags=["notebook"])
FIELDS = "id text due_date links tags branch source started_at closed_at created_at updated_at"


async def entries_out(db: AsyncSession, user: User, rows: list[NotebookEntry]) -> list[NoteOut]:
    tickets = await notebook.linked_tickets(db, user, rows)

    def one(e: NotebookEntry) -> NoteOut:
        linked = tickets.get(e.ticket_id) if e.ticket_id else None
        return NoteOut(
            **{f: getattr(e, f) for f in FIELDS.split()},
            ticket=NoteTicketOut(**asdict(linked)) if linked else None,
            images=[_image(e, i) for i in e.images],
        )

    return [one(e) for e in rows]


def _image(entry: NotebookEntry, image: dict[str, Any]) -> NoteImageOut:
    url = f"/api/v1/me/notebook/{entry.id}/images/{image['id']}"
    return NoteImageOut(**{k: v for k, v in image.items() if k != "key"}, url=url)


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


@router.get("/summary", response_model=NotebookSummaryOut)
async def get_summary(
    principal: CurrentPrincipal, db: Db, lang: Literal["en", "es"] = "en"
) -> NotebookSummaryOut:
    """Where you left off: what you closed yesterday, what is due today and late, what
    matters most and the week. Counted from your dates, in your time zone; no model."""
    user = principal.user
    s = await notebook_summary.summary(db, user)
    seen = [*s.due_today, *s.late, *s.left_yesterday, *s.focus]
    keys = {tid: t.key for tid, t in (await notebook.linked_tickets(db, user, seen)).items()}

    async def out(rows: list[NotebookEntry]) -> list[NoteOut]:
        return await entries_out(db, user, rows)

    return NotebookSummaryOut(
        date=s.today,
        pending=s.pending,
        due_today=await out(s.due_today),
        late=await out(s.late),
        left_yesterday=await out(s.left_yesterday),
        closed_yesterday=len(s.closed_yesterday),
        focus=await out(s.focus),
        closed_by_day=[NotebookDayOut(date=d, closed=n) for d, n in s.closed_by_day],
        blocks=notebook_summary.blocks(s, keys, lang),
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


@router.patch("/{entry_id}", response_model=NoteOut)
async def patch_entry(
    entry_id: uuid.UUID, body: NotePatch, principal: CurrentPrincipal, db: Db
) -> NoteOut:
    """Edit an entry, or postpone it with a new due_date. Only the fields you send change."""
    entry = await notebook.get_entry(db, principal.user, entry_id)
    sent = body.model_fields_set
    changes = notebook.EntryChanges(
        **body.model_dump(exclude={"links", "tags"}),
        links=None if body.links is None else tuple(body.links),
        tags=None if body.tags is None else tuple(body.tags),
        clear_due_date="due_date" in sent and body.due_date is None,
        clear_ticket="ticket" in sent and body.ticket is None,
        clear_branch="branch" in sent and body.branch is None,
    )
    entry = await notebook.update_entry(db, principal.user, entry, changes)
    return await entry_out(db, principal.user, entry)


@router.post("/{entry_id}/start", response_model=NoteOut)
async def start_entry(
    entry_id: uuid.UUID, body: NoteStart, principal: CurrentPrincipal, db: Db
) -> NoteOut:
    """Start it: on top as in progress. With `project` and no linked ticket, the ticket is
    created and assigned to you."""
    entry = await notebook.get_entry(db, principal.user, entry_id)
    spec = notebook.Start(**body.model_dump(exclude={"type"}), type=TicketType(body.type))
    entry = await notebook.start_entry(db, principal.user, entry, spec)
    return await entry_out(db, principal.user, entry)


@router.post("/{entry_id}/close", response_model=NoteOut)
async def close_entry(entry_id: uuid.UUID, principal: CurrentPrincipal, db: Db) -> NoteOut:
    """Mark it validated: it moves to Closed with today's date."""
    entry = await notebook.get_entry(db, principal.user, entry_id)
    return await entry_out(db, principal.user, await notebook.close_entry(db, entry))


@router.post("/{entry_id}/reopen", response_model=NoteOut)
async def reopen_entry(entry_id: uuid.UUID, principal: CurrentPrincipal, db: Db) -> NoteOut:
    """Back to Pending."""
    entry = await notebook.get_entry(db, principal.user, entry_id)
    return await entry_out(db, principal.user, await notebook.reopen_entry(db, entry))


@router.delete("/{entry_id}", status_code=204)
async def delete_entry(entry_id: uuid.UUID, principal: CurrentPrincipal, db: Db) -> Response:
    entry = await notebook.get_entry(db, principal.user, entry_id)
    await notebook.delete_entry(db, entry)
    return Response(status_code=204)


@router.post("/{entry_id}/images", response_model=NoteOut, status_code=201)
async def add_image(
    entry_id: uuid.UUID,
    file: Annotated[UploadFile, File(description="PNG, JPEG, WebP or GIF")],
    principal: CurrentPrincipal,
    db: Db,
) -> NoteOut:
    """Add a screenshot or a photo to an entry. It loses EXIF and shrinks to 2048 px."""
    entry = await notebook.get_entry(db, principal.user, entry_id)
    data = await file.read(attachments.max_bytes() + 1)
    await notebook_images.add_image(db, entry, filename=file.filename or "image", data=data)
    return await entry_out(db, principal.user, entry)


@router.get("/{entry_id}/images/{image_id}", response_class=Response)
async def get_image(
    entry_id: uuid.UUID, image_id: uuid.UUID, principal: CurrentPrincipal, db: Db
) -> Response:
    """The image's bytes, only for the entry's owner."""
    entry = await notebook.get_entry(db, principal.user, entry_id)
    image = notebook_images.find_image(entry, image_id)
    storage = get_storage()
    url = await storage.download_url(image["key"], image["filename"], inline=True)
    if url is not None:
        return RedirectResponse(url, status_code=302)
    return Response(
        content=await storage.get(image["key"]),
        media_type=image["mime_type"],
        headers={"Cache-Control": "private, max-age=300", "X-Content-Type-Options": "nosniff"},
    )


@router.delete("/{entry_id}/images/{image_id}", response_model=NoteOut)
async def remove_image(
    entry_id: uuid.UUID, image_id: uuid.UUID, principal: CurrentPrincipal, db: Db
) -> NoteOut:
    entry = await notebook.get_entry(db, principal.user, entry_id)
    await notebook_images.remove_image(db, entry, image_id)
    return await entry_out(db, principal.user, entry)
