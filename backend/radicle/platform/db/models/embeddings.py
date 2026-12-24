import uuid
from datetime import datetime

from sqlalchemy import Boolean, CheckConstraint, DateTime, ForeignKey, Index, Text, func
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column

from radicle.platform.db.models.base import Base, utcnow

MODEL_STATES = ("queued", "downloading", "ready", "failed")


class EmbeddingModel(Base):
    """A local embedding model the admin asked for (RAD-203). Its files live in the data
    dir; at most one row is active, and Docs search embeds with it."""

    __tablename__ = "embedding_models"
    __table_args__ = (
        CheckConstraint(
            "state IN ('queued', 'downloading', 'ready', 'failed')",
            name="ck_embedding_models_state",
        ),
        Index("ux_embedding_models_active", "active", unique=True, postgresql_where="active"),
    )

    model_id: Mapped[str] = mapped_column(Text, primary_key=True)
    state: Mapped[str] = mapped_column(Text, default="queued", server_default="queued")
    error: Mapped[str | None] = mapped_column(Text)
    active: Mapped[bool] = mapped_column(Boolean, default=False, server_default="false")
    downloaded_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, server_default=func.now()
    )
    updated_by: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL")
    )
