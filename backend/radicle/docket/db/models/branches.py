import enum
import uuid
from datetime import datetime
from typing import Any

from sqlalchemy import Boolean, DateTime, ForeignKey, Integer, Text, UniqueConstraint, func
from sqlalchemy.dialects.postgresql import ARRAY, JSONB
from sqlalchemy.orm import Mapped, mapped_column, relationship

from radicle.docket.db.models.projects import ProjectRepo
from radicle.platform.db.models.base import Base, utcnow
from radicle.platform.db.models.users import User


class BranchState(enum.StrEnum):
    working = "working"
    ready = "ready"
    merged = "merged"


class BranchStage(enum.StrEnum):
    """How far a branch is, in order."""

    plan = "plan"
    dev = "dev"
    review = "review"
    tests = "tests"
    ready = "ready"


class RepoBranch(Base):
    """A branch of a repo of a project's Context (RAD-171, ADR 0084): what GitHub says of it,
    what the agent that works on it said before pushing, and the ticket it is for."""

    __tablename__ = "repo_branches"
    __table_args__ = (UniqueConstraint("repo_id", "name", name="uq_repo_branches_name"),)

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid.uuid4)
    repo_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("project_repos.id", ondelete="CASCADE"))
    name: Mapped[str] = mapped_column(Text)
    ticket_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("tickets.id", ondelete="SET NULL"), index=True
    )
    # Who said which ticket it is for, or that it is for none; empty when its name says it.
    linked_by_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL")
    )
    stage: Mapped[str | None] = mapped_column(Text)  # BranchStage someone chose

    # What GitHub said the last time, against the branch it comes from.
    on_github: Mapped[bool] = mapped_column(Boolean, default=False, server_default="false")
    sha: Mapped[str | None] = mapped_column(Text)
    base: Mapped[str | None] = mapped_column(Text)
    base_sha: Mapped[str | None] = mapped_column(Text)
    ahead: Mapped[int | None] = mapped_column(Integer)
    behind: Mapped[int | None] = mapped_column(Integer)
    added: Mapped[int | None] = mapped_column(Integer)
    removed: Mapped[int | None] = mapped_column(Integer)
    commits: Mapped[list[dict[str, Any]]] = mapped_column(JSONB, default=list, server_default="[]")
    # Its commits since the main branch, oldest first: what tells which branch it comes from.
    chain: Mapped[list[str]] = mapped_column(ARRAY(Text), default=list, server_default="{}")
    changed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    merged_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    # Of its open pull request.
    checks: Mapped[str | None] = mapped_column(Text)  # passing, running or failing
    review: Mapped[str | None] = mapped_column(Text)  # approved, changes or waiting
    conflicts: Mapped[bool] = mapped_column(Boolean, default=False, server_default="false")
    # When the pull request had changed last, the last time Radicle read all this.
    pull_seen: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))

    # What the agent or person that works on it said.
    title: Mapped[str | None] = mapped_column(Text)
    state: Mapped[str | None] = mapped_column(Text)  # BranchState
    reported_by_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL")
    )
    reported_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, server_default=func.now()
    )

    repo: Mapped[ProjectRepo] = relationship(lazy="joined")
    reported_by: Mapped[User | None] = relationship(foreign_keys=[reported_by_id], lazy="joined")
