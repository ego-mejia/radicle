import enum
import uuid
from datetime import datetime
from decimal import Decimal

from sqlalchemy import DateTime, Enum, ForeignKey, Index, Integer, Numeric, Text, func
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from radicle.platform.db.models.base import Base, utcnow
from radicle.platform.db.models.users import User


class ProposalStatus(enum.StrEnum):
    proposed = "proposed"
    approved = "approved"
    rejected = "rejected"


class EstimateProposal(Base):
    """A new estimate for a ticket, waiting for a person (RAD-190, ADR 0069). A ticket has at
    most one waiting."""

    __tablename__ = "estimate_proposals"
    __table_args__ = (
        Index("ix_estimate_proposals_ticket", "ticket_id"),
        Index(
            "uq_estimate_proposals_waiting",
            "ticket_id",
            unique=True,
            postgresql_where="status = 'proposed'",
        ),
    )

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    ticket_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("tickets.id", ondelete="CASCADE"))
    from_hours: Mapped[Decimal | None] = mapped_column(Numeric(7, 2))
    to_hours: Mapped[Decimal] = mapped_column(Numeric(7, 2))
    # With agents at the new estimate: likely and up to.
    agent_minutes: Mapped[int] = mapped_column(Integer)
    agent_minutes_max: Mapped[int] = mapped_column(Integer)
    reason: Mapped[str] = mapped_column(Text)
    status: Mapped[ProposalStatus] = mapped_column(
        Enum(ProposalStatus, name="estimate_proposal_status"), default=ProposalStatus.proposed
    )
    proposed_by_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL")
    )
    decided_by_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL")
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, server_default=func.now()
    )
    decided_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))

    proposed_by: Mapped[User | None] = relationship(foreign_keys=[proposed_by_id], lazy="joined")
