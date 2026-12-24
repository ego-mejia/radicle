import uuid
from datetime import date
from typing import Any, Literal

from pydantic import Field

from radicle.platform.api.schemas import Date, Input, Output, UtcDatetime


class NoteTicketOut(Output):
    key: str
    title: str
    status: str
    category: str = Field(description="todo, in_progress or done")


class NoteImageOut(Output):
    id: uuid.UUID
    filename: str
    mime_type: str
    width: int
    height: int
    size_bytes: int
    url: str = Field(description="Its bytes, for the entry's owner")


class NoteOut(Output):
    id: uuid.UUID
    text: str
    due_date: date | None
    links: list[str]
    tags: list[str]
    ticket: NoteTicketOut | None = Field(description="null when none, or you can't see it")
    branch: str | None
    source: str | None = Field(description="What was said in the chat, as it was said")
    images: list[NoteImageOut]
    started_at: UtcDatetime | None
    closed_at: UtcDatetime | None = Field(description="When it was validated; null if pending")
    created_at: UtcDatetime
    updated_at: UtcDatetime


class NotebookCounts(Output):
    pending: int
    closed: int


class NotebookPageOut(Output):
    items: list[NoteOut]
    next_cursor: str | None = None
    counts: NotebookCounts


class NoteCreate(Input):
    text: str = Field(description="The entry, already tidy")
    due_date: date | None = None
    links: list[str] = Field(default_factory=list, description="https:// links")
    tags: list[str] = Field(default_factory=list)
    ticket: str | None = Field(default=None, description="Ticket key to link, e.g. PA-4")
    branch: str | None = Field(default=None, description="Git branch, e.g. fix/login-error")
    source: str | None = Field(default=None, description="What the person said, as they said it")


class NotesCreate(Input):
    entries: list[NoteCreate] = Field(min_length=1, max_length=20)


class NotesOut(Output):
    items: list[NoteOut]


class NotePatch(Input):
    """Only the fields you send change; null clears due_date, ticket or branch."""

    text: str | None = None
    due_date: date | None = Field(default=None, description="A new date postpones it")
    links: list[str] | None = None
    tags: list[str] | None = None
    ticket: str | None = None
    branch: str | None = None


class NoteStart(Input):
    project: str | None = Field(
        default=None, description="Project key. With it, an entry without ticket gets one"
    )
    type: Literal["task", "bug", "draft"] = "task"
    area: str | None = Field(default=None, description="Required by tasks and bugs")
    branch: str | None = Field(default=None, description="The branch you will work on")


class NotebookDayOut(Output):
    date: Date
    closed: int


class NotebookSummaryOut(Output):
    """Where you left off, counted from your notebook's dates in your time zone."""

    date: Date = Field(description="Today, in your time zone")
    pending: int
    due_today: list[NoteOut]
    late: list[NoteOut] = Field(description="Pending with a due date before today")
    left_yesterday: list[NoteOut] = Field(description="Written yesterday, still pending")
    closed_yesterday: int
    focus: list[NoteOut] = Field(description="What matters most: started, late, due soonest")
    closed_by_day: list[NotebookDayOut] = Field(description="The last 7 days, today last")
    blocks: list[dict[str, Any]] = Field(description="The same, as blocks of the UI kit")
