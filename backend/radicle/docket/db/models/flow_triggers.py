import uuid
from datetime import datetime
from typing import Any

from sqlalchemy import DateTime, ForeignKey, Text, UniqueConstraint, func
from sqlalchemy.dialects.postgresql import CITEXT, JSONB, UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from radicle.docket.db.models.projects import Area
from radicle.platform.db.models.base import Base, utcnow
from radicle.platform.db.models.users import User


class FlowTrigger(Base):
    """What starts a flow by itself in a project (RAD-197, ADR 0073): a time or something that
    happens on GitHub. Without one, people start it by hand. It names the flow, so the
    project's own copy of a template takes the template's place here too."""

    __tablename__ = "flow_triggers"
    __table_args__ = (UniqueConstraint("project_id", "flow", name="uq_flow_triggers_flow"),)

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    project_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("projects.id", ondelete="CASCADE"))
    flow: Mapped[str] = mapped_column(CITEXT)
    kind: Mapped[str] = mapped_column(Text)  # "schedule" or a github.* event
    # {"every", "at", "timezone"} or {"repo", "branch"}, checked by services.flow_triggers.
    config: Mapped[dict[str, Any]] = mapped_column(JSONB)
    # Where the tickets it creates go.
    area_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("areas.id", ondelete="SET NULL"))
    # Whoever set it: what it starts, it starts with their permissions.
    created_by_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL")
    )
    next_run_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), index=True)
    last_run_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    problem: Mapped[str | None] = mapped_column(Text)  # code of why it last didn't start
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, server_default=func.now()
    )

    area: Mapped[Area | None] = relationship(lazy="joined")
    created_by: Mapped[User | None] = relationship(lazy="joined")
