import uuid
from datetime import date

from pydantic import Field

from radicle.platform.api.schemas import Input, Output, UtcDatetime


class NoteOut(Output):
    id: uuid.UUID
    text: str
    due_date: date | None
    links: list[str]
    tags: list[str]
    branch: str | None
    source: str | None = Field(description="What was said in the chat, as it was said")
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
    branch: str | None = Field(default=None, description="Git branch, e.g. fix/login-error")
    source: str | None = Field(default=None, description="What the person said, as they said it")


class NotesCreate(Input):
    entries: list[NoteCreate] = Field(min_length=1, max_length=20)


class NotesOut(Output):
    items: list[NoteOut]
