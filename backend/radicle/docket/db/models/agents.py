import enum
import uuid
from datetime import datetime

from sqlalchemy import (
    Boolean,
    DateTime,
    Enum,
    ForeignKey,
    Index,
    Integer,
    Text,
    UniqueConstraint,
    func,
)
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from radicle.platform.db.models.base import Base, utcnow
from radicle.platform.db.models.users import User


class AgentProfile(Base):
    """What the Agents screen shows about an agent besides its user row (ADR 0049)."""

    __tablename__ = "agent_profiles"
    __table_args__ = (Index("uq_agent_profiles_builtin", "builtin", unique=True),)

    user_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), primary_key=True
    )
    department: Mapped[str] = mapped_column(Text, default="", server_default="")
    role: Mapped[str] = mapped_column(Text, default="", server_default="")
    color: Mapped[str | None] = mapped_column(Text)
    # leaves, bolt, pixels, magnifier, feather or fan (ADR 0050); null: the role suggests one.
    sprout: Mapped[str | None] = mapped_column(Text)
    # The catalog folder it came from, for the agents that come with Radicle (ADR 0056).
    builtin: Mapped[str | None] = mapped_column(Text)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, server_default=func.now(), onupdate=utcnow
    )


class AgentTask(Base):
    """A standing task: when it runs and what the agent does. The agent's Claude reads them."""

    __tablename__ = "agent_tasks"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    agent_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), index=True
    )
    trigger: Mapped[str] = mapped_column(Text)
    action: Mapped[str] = mapped_column(Text)
    enabled: Mapped[bool] = mapped_column(Boolean, default=True, server_default="true")
    position: Mapped[int] = mapped_column(Integer, default=0, server_default="0")
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, server_default=func.now()
    )


class PromptStatus(enum.StrEnum):
    proposed = "proposed"
    approved = "approved"
    rejected = "rejected"


class PromptVersion(Base):
    """One version of an agent's prompt. The one in use is the newest approved (ADR 0049)."""

    __tablename__ = "agent_prompt_versions"
    __table_args__ = (UniqueConstraint("agent_id", "number"),)

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    agent_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    number: Mapped[int] = mapped_column(Integer)
    body: Mapped[str] = mapped_column(Text)
    note: Mapped[str] = mapped_column(Text, default="", server_default="")
    status: Mapped[PromptStatus] = mapped_column(
        Enum(PromptStatus, name="agent_prompt_status"), default=PromptStatus.proposed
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
    decided_by: Mapped[User | None] = relationship(foreign_keys=[decided_by_id], lazy="joined")


class PromptEvalCase(Base):
    """One case of an agent's eval set: what it is asked and what a good answer does (ADR 0049).
    The user's Claude runs the cases against a prompt version and sends the results."""

    __tablename__ = "prompt_eval_cases"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    agent_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), index=True
    )
    name: Mapped[str] = mapped_column(Text)
    input: Mapped[str] = mapped_column(Text)
    expected: Mapped[str] = mapped_column(Text, default="", server_default="")
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, server_default=func.now()
    )

    results: Mapped[list["PromptEvalResult"]] = relationship(
        lazy="selectin", cascade="all, delete-orphan", passive_deletes=True
    )


class PromptEvalResult(Base):
    """The last run of one case against one prompt version."""

    __tablename__ = "prompt_eval_results"

    case_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("prompt_eval_cases.id", ondelete="CASCADE"), primary_key=True
    )
    version_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("agent_prompt_versions.id", ondelete="CASCADE"), primary_key=True, index=True
    )
    passed: Mapped[bool] = mapped_column(Boolean)
    output: Mapped[str] = mapped_column(Text, default="", server_default="")
    ran_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, server_default=func.now()
    )

    version: Mapped[PromptVersion] = relationship(lazy="joined")
