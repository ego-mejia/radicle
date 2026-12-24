import uuid
from datetime import datetime
from typing import Any

from sqlalchemy import CheckConstraint, DateTime, ForeignKey, Index, Text, func
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from radicle.docket.db.models.projects import Project
from radicle.platform.db.models.base import Base, utcnow
from radicle.platform.db.models.users import User


class CustomView(Base):
    """A view someone put together with the blocks of the UI kit, almost always their Claude in
    a chat (RAD-178). It keeps what each block asks for, never the numbers: they are worked out
    for whoever opens it."""

    __tablename__ = "custom_views"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    owner_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), index=True
    )
    title: Mapped[str] = mapped_column(Text)
    description: Mapped[str] = mapped_column(Text, default="", server_default="")
    # The range it opens with: week or month.
    range: Mapped[str] = mapped_column(Text, default="week", server_default="week")
    # RQL for every block, like project = RAD.
    query: Mapped[str | None] = mapped_column(Text)
    blocks: Mapped[list[dict[str, Any]]] = mapped_column(JSONB)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, server_default=func.now()
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, server_default=func.now()
    )

    owner: Mapped[User] = relationship(lazy="joined")
    shares: Mapped[list["CustomViewShare"]] = relationship(
        lazy="selectin", cascade="all, delete-orphan", order_by="CustomViewShare.id"
    )


class CustomViewShare(Base):
    """A person, or everyone in a project, who may open the view (exactly one)."""

    __tablename__ = "custom_view_shares"
    __table_args__ = (
        CheckConstraint(
            "(project_id IS NULL) <> (user_id IS NULL)", name="ck_custom_view_shares_one"
        ),
        Index("ux_custom_view_shares_user", "view_id", "user_id", unique=True),
        Index("ux_custom_view_shares_project", "view_id", "project_id", unique=True),
    )

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    view_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("custom_views.id", ondelete="CASCADE"))
    user_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), index=True
    )
    project_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("projects.id", ondelete="CASCADE"), index=True
    )

    user: Mapped[User | None] = relationship(lazy="joined")
    project: Mapped[Project | None] = relationship(lazy="joined")
