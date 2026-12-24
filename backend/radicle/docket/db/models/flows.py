import enum
import uuid
from datetime import datetime
from typing import Any

from sqlalchemy import (
    DateTime,
    Enum,
    ForeignKey,
    Index,
    Integer,
    Text,
    UniqueConstraint,
    func,
    text,
)
from sqlalchemy.dialects.postgresql import CITEXT, JSONB, UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from radicle.docket.db.models.projects import Project
from radicle.platform.db.models.base import Base, utcnow
from radicle.platform.db.models.users import User


class FlowVersionStatus(enum.StrEnum):
    draft = "draft"
    published = "published"


class Flow(Base):
    """How a kind of work gets done, as data (RAD-113): stages with gates, branches and loop
    limits. A flow without a project is a global template that a project may override with
    its own copy (`based_on_id`). Radicle stores and checks flows; the user's agents follow
    them over MCP. Radicle never runs them (RAD-205)."""

    __tablename__ = "flows"
    __table_args__ = (
        Index(
            "uq_flows_global_slug",
            "slug",
            unique=True,
            postgresql_where=text("project_id IS NULL"),
        ),
        Index(
            "uq_flows_project_slug",
            "project_id",
            "slug",
            unique=True,
            postgresql_where=text("project_id IS NOT NULL"),
        ),
    )

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    slug: Mapped[str] = mapped_column(CITEXT)
    name: Mapped[str] = mapped_column(Text)
    description: Mapped[str] = mapped_column(Text, default="", server_default="")
    # The ticket type it is meant for, as a key ("task", "bug"...); types become data in RAD-112.
    ticket_type: Mapped[str | None] = mapped_column(Text)
    project_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("projects.id", ondelete="CASCADE")
    )
    based_on_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("flows.id", ondelete="SET NULL")
    )
    created_by_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL")
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, server_default=func.now()
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, server_default=func.now(), onupdate=utcnow
    )

    project: Mapped[Project | None] = relationship(lazy="joined")
    created_by: Mapped[User | None] = relationship(lazy="joined")


class FlowVersion(Base):
    """One version of a flow's definition. Tickets follow the newest published one."""

    __tablename__ = "flow_versions"
    __table_args__ = (UniqueConstraint("flow_id", "number"),)

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    flow_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("flows.id", ondelete="CASCADE"))
    number: Mapped[int] = mapped_column(Integer)
    # {"start": "...", "stages": [...], "edges": [...]}, checked by services.flow_graph.
    definition: Mapped[dict[str, Any]] = mapped_column(JSONB)
    note: Mapped[str] = mapped_column(Text, default="", server_default="")
    status: Mapped[FlowVersionStatus] = mapped_column(
        Enum(FlowVersionStatus, name="flow_version_status"), default=FlowVersionStatus.draft
    )
    created_by_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL")
    )
    published_by_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL")
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, server_default=func.now()
    )
    published_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))

    created_by: Mapped[User | None] = relationship(foreign_keys=[created_by_id], lazy="joined")
    published_by: Mapped[User | None] = relationship(foreign_keys=[published_by_id], lazy="joined")
