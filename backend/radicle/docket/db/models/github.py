import enum
import uuid
from datetime import datetime

from sqlalchemy import (
    BigInteger,
    Boolean,
    DateTime,
    ForeignKey,
    Integer,
    Text,
    UniqueConstraint,
    func,
)
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from radicle.docket.db.models.projects import ProjectRepo
from radicle.platform.db.models.base import Base, utcnow


class GitHubKind(enum.StrEnum):
    issue = "issue"
    pr = "pr"


class GitHubState(enum.StrEnum):
    open = "open"
    closed = "closed"
    merged = "merged"


class GitHubConnection(Base):
    """A repo of a project's Context connected to GitHub with a token (RAD-198, ADR 0067).
    The token and the webhook's secret are encrypted and never leave the server."""

    __tablename__ = "github_connections"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    repo_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("project_repos.id", ondelete="CASCADE"), unique=True
    )
    github_id: Mapped[int] = mapped_column(BigInteger)  # the repo itself, whatever its name
    full_name: Mapped[str] = mapped_column(Text)  # owner/repo, as GitHub writes it
    private: Mapped[bool] = mapped_column(Boolean)
    token_encrypted: Mapped[str] = mapped_column(Text)
    login: Mapped[str] = mapped_column(Text)  # whose token it is, on GitHub
    # A classic token that opens every repo of its owner: the app asks for a smaller one.
    broad: Mapped[bool] = mapped_column(Boolean, default=False, server_default="false")
    webhook_secret_encrypted: Mapped[str | None] = mapped_column(Text)
    issues_to_inbox: Mapped[bool] = mapped_column(Boolean, default=True, server_default="true")
    # The last commit of each branch, to tell a push; None until the first reading.
    branches: Mapped[dict[str, str] | None] = mapped_column(JSONB)
    # The newest change already read; the next reading starts there.
    changed_to: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    synced_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    problem: Mapped[str | None] = mapped_column(Text)  # code of the last failure
    connected_by_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL")
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, server_default=func.now()
    )

    repo: Mapped[ProjectRepo] = relationship(lazy="joined")


class GitHubItem(Base):
    """An issue or a pull request, as it was the last time Radicle read it."""

    __tablename__ = "github_items"
    __table_args__ = (UniqueConstraint("connection_id", "number", name="uq_github_items_number"),)

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    connection_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("github_connections.id", ondelete="CASCADE")
    )
    number: Mapped[int] = mapped_column(Integer)
    kind: Mapped[str] = mapped_column(Text)  # GitHubKind
    state: Mapped[str] = mapped_column(Text)  # GitHubState
    title: Mapped[str] = mapped_column(Text)
    url: Mapped[str] = mapped_column(Text)
    author: Mapped[str] = mapped_column(Text)
    draft: Mapped[bool] = mapped_column(Boolean, default=False, server_default="false")
    # Only pull requests: from which branch and into which one.
    branch: Mapped[str | None] = mapped_column(Text)
    base: Mapped[str | None] = mapped_column(Text)
    opened_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    changed_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    closed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))

    connection: Mapped[GitHubConnection] = relationship(lazy="joined")


class GitHubLink(Base):
    """A ticket and an issue or pull request about the same work."""

    __tablename__ = "github_links"

    ticket_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("tickets.id", ondelete="CASCADE"), primary_key=True
    )
    item_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("github_items.id", ondelete="CASCADE"), primary_key=True, index=True
    )
    # Empty when Radicle linked it, because its title or its branch names the ticket.
    created_by_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL")
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, server_default=func.now()
    )
