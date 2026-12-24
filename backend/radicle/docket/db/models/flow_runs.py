import enum
import uuid
from datetime import datetime
from typing import Any

from sqlalchemy import DateTime, Enum, ForeignKey, Index, Integer, Text, UniqueConstraint, text
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from radicle.docket.db.models.flows import FlowVersion
from radicle.platform.db.models.base import Base, utcnow
from radicle.platform.db.models.users import User


class FlowRunStatus(enum.StrEnum):
    active = "active"
    done = "done"
    cancelled = "cancelled"


class FlowStepStatus(enum.StrEnum):
    ready = "ready"  # assigned; waits for its agent to start it
    running = "running"
    asking = "asking"  # its agent asked a person; waits in To approve
    review = "review"  # delivered; another agent reviews it (agent gate)
    approval = "approval"  # delivered; a person approves it in To approve (human gate)
    done = "done"
    returned = "returned"  # changes were asked; the next step redoes the stage
    cancelled = "cancelled"


def _by() -> Any:
    """A user column that outlives the user."""
    return mapped_column(ForeignKey("users.id", ondelete="SET NULL"))


CLOSED = {FlowStepStatus.done, FlowStepStatus.returned, FlowStepStatus.cancelled}
OPEN_STEPS = tuple(s for s in FlowStepStatus if s not in CLOSED)
_ACTIVE = text("status = 'active'")


class FlowRun(Base):
    """One run of a published flow version on a ticket (RAD-114, ADR 0055). Radicle records
    it; the connected agents move it over MCP. Radicle never runs them (ADR 0052)."""

    __tablename__ = "flow_runs"
    __table_args__ = (
        Index("uq_flow_runs_active", "ticket_id", unique=True, postgresql_where=_ACTIVE),
    )

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    ticket_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("tickets.id", ondelete="CASCADE"), index=True
    )
    version_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("flow_versions.id", ondelete="CASCADE")
    )
    status: Mapped[FlowRunStatus] = mapped_column(
        Enum(FlowRunStatus, name="flow_run_status"), default=FlowRunStatus.active
    )
    # Its own copy of the version's definition when someone changed who does a step for this
    # ticket (ADR 0072); null follows the version as it is.
    definition: Mapped[dict[str, Any] | None] = mapped_column(JSONB(none_as_null=True))
    # What started it, when nobody did it by hand: {"kind": "github.push", "branch": ...}.
    trigger: Mapped[dict[str, Any] | None] = mapped_column(JSONB(none_as_null=True))
    stage: Mapped[str | None] = mapped_column(Text)  # the current stage; null once it ends
    started_by_id: Mapped[uuid.UUID | None] = _by()
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, onupdate=utcnow
    )
    finished_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))

    version: Mapped[FlowVersion] = relationship(lazy="joined")
    started_by: Mapped[User | None] = relationship(lazy="joined")
    steps: Mapped[list["FlowStep"]] = relationship(
        lazy="selectin", order_by="FlowStep.number", cascade="all, delete-orphan"
    )


class FlowStep(Base):
    """One pass through a stage. A stage done again (a loop, or changes asked) is a new step."""

    __tablename__ = "flow_steps"
    __table_args__ = (UniqueConstraint("run_id", "number"),)

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    run_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("flow_runs.id", ondelete="CASCADE"))
    number: Mapped[int] = mapped_column(Integer)
    stage: Mapped[str] = mapped_column(Text)
    status: Mapped[FlowStepStatus] = mapped_column(
        Enum(FlowStepStatus, name="flow_step_status"), default=FlowStepStatus.ready
    )
    assignee_id: Mapped[uuid.UUID | None] = _by()
    # Why nobody was assigned (no agent with the stage's role in the project).
    notice: Mapped[str] = mapped_column(Text, default="")
    # The index of the edge it leaves by (in the version's definition) and what was reported.
    edge: Mapped[int | None] = mapped_column(Integer)
    outcome: Mapped[str | None] = mapped_column(Text)
    summary: Mapped[str] = mapped_column(Text, default="")
    tokens: Mapped[int | None] = mapped_column(Integer)  # what its agent said it used
    # [{"question", "asked_at", "answer", "answered_by", "answered_at"}], oldest first.
    questions: Mapped[list[dict[str, Any]]] = mapped_column(JSONB, default=list)
    decided_by_id: Mapped[uuid.UUID | None] = _by()
    decision_note: Mapped[str] = mapped_column(Text, default="")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    started_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    finished_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    decided_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))

    assignee: Mapped[User | None] = relationship(foreign_keys=[assignee_id], lazy="joined")
    decided_by: Mapped[User | None] = relationship(foreign_keys=[decided_by_id], lazy="joined")
