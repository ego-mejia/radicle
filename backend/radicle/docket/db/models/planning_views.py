import uuid
from datetime import datetime
from typing import Any

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    DateTime,
    ForeignKey,
    Index,
    Text,
    func,
)
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from radicle.platform.db.models.base import Base, utcnow
from radicle.platform.db.models.groups import Group
from radicle.platform.db.models.users import User


class PlanningView(Base):
    """A table of projects with dates someone saved to share (RAD-188). `config` keeps the
    chosen projects, columns, states and the dates and lead typed for each project; what a
    person sees of it is decided when they open it."""

    __tablename__ = "planning_views"
    __table_args__ = (Index("ux_planning_views_public_token", "public_token", unique=True),)

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    owner_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), index=True
    )
    name: Mapped[str] = mapped_column(Text)
    config: Mapped[dict[str, Any]] = mapped_column(JSONB, default=dict, server_default="{}")
    # A read-only link without an account; cleared to revoke it.
    public_token: Mapped[str | None] = mapped_column(Text)
    # Whose access decides what the public link shows.
    public_by: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"))
    public_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, server_default=func.now()
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, server_default=func.now()
    )

    owner: Mapped[User] = relationship(lazy="joined", foreign_keys=[owner_id])
    shares: Mapped[list["PlanningViewShare"]] = relationship(
        lazy="selectin", cascade="all, delete-orphan", order_by="PlanningViewShare.id"
    )


class PlanningViewShare(Base):
    """A person or a group who may see the view, and maybe change it (exactly one)."""

    __tablename__ = "planning_view_shares"
    __table_args__ = (
        CheckConstraint(
            "(group_id IS NULL) <> (user_id IS NULL)", name="ck_planning_view_shares_one"
        ),
        Index("ux_planning_view_shares_user", "view_id", "user_id", unique=True),
        Index("ux_planning_view_shares_group", "view_id", "group_id", unique=True),
    )

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    view_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("planning_views.id", ondelete="CASCADE"))
    user_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), index=True
    )
    group_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("groups.id", ondelete="CASCADE"), index=True
    )
    can_edit: Mapped[bool] = mapped_column(Boolean, default=False, server_default="false")

    user: Mapped[User | None] = relationship(lazy="joined")
    group: Mapped[Group | None] = relationship(lazy="joined")
