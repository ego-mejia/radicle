"""Cleanup plans (RAD-195, ADR 0077): what an agent proposes to tidy in a space, change by
change, and what a person decided about each one."""

import enum
import uuid
from datetime import datetime
from typing import Any

from sqlalchemy import BigInteger, DateTime, ForeignKey, Index, Text, func
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import Mapped, mapped_column

from radicle.platform.db.models.base import Base, _enum, utcnow


class CleanupStatus(enum.StrEnum):
    pending = "pending"
    applied = "applied"
    discarded = "discarded"
    undone = "undone"
    superseded = "superseded"


class FolioCleanup(Base):
    __tablename__ = "folio_cleanups"
    __table_args__ = (Index("ix_folio_cleanups_space", "space_id", "created_at"),)

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    space_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("folio_spaces.id", ondelete="CASCADE"))
    status: Mapped[CleanupStatus] = mapped_column(
        _enum(CleanupStatus, "folio_cleanup_status"), default=CleanupStatus.pending
    )
    summary: Mapped[str] = mapped_column(Text, default="", server_default="")
    pages: Mapped[int] = mapped_column(BigInteger)  # how many the space had when it was written
    # In order: {action, page, into, parent, space, title, content, reason, state, error,
    # before}. `before` is what undoing needs. Always read and written with the plan.
    changes: Mapped[list[dict[str, Any]]] = mapped_column(JSONB)
    proposed_by: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id"))
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, server_default=func.now()
    )
    decided_by: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("users.id"))
    decided_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    comment: Mapped[str | None] = mapped_column(Text)  # why it was discarded, for the agent
