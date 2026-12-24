import enum
import uuid
from datetime import datetime
from typing import Any

from pgvector.sqlalchemy import Vector
from sqlalchemy import (
    Boolean,
    CheckConstraint,
    DateTime,
    Enum,
    ForeignKey,
    Integer,
    LargeBinary,
    Text,
    UniqueConstraint,
    func,
    text,
    true,
)
from sqlalchemy.dialects.postgresql import CITEXT, JSONB, UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from radicle.docket.db.models.projects import Project
from radicle.platform.db.models.base import Base, utcnow
from radicle.platform.db.models.users import User


class SkillStatus(enum.StrEnum):
    draft = "draft"
    in_review = "in_review"
    approved = "approved"
    rejected = "rejected"


class SkillPack(Base):
    """A package of skills installed from its public repository (ADR 0066). The id is the
    catalog's; removing the package removes its skills."""

    __tablename__ = "skill_packs"

    id: Mapped[str] = mapped_column(Text, primary_key=True)
    repo: Mapped[str] = mapped_column(Text)
    # The commit its newest versions come from; agents load the approved ones.
    commit: Mapped[str] = mapped_column(Text)
    installed_by_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL")
    )
    installed_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, server_default=func.now()
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, server_default=func.now(), onupdate=utcnow
    )

    installed_by: Mapped[User | None] = relationship(lazy="joined")


class SkillPackLink(Base):
    """A package someone added with a link to GitHub (ADR 0081), installed or not. `data` is what
    the catalog says of its own packages: the skills at one commit, with their files."""

    __tablename__ = "skill_pack_links"
    __table_args__ = (
        CheckConstraint("state IN ('reading', 'ready', 'failed')", name="state"),
        UniqueConstraint("repo", "ref", "folder"),
    )

    id: Mapped[str] = mapped_column(Text, primary_key=True)
    url: Mapped[str] = mapped_column(Text)
    repo: Mapped[str] = mapped_column(Text)
    ref: Mapped[str] = mapped_column(Text)
    folder: Mapped[str] = mapped_column(Text)
    state: Mapped[str] = mapped_column(Text)
    # Skills reviewed so far, of how many.
    done: Mapped[int] = mapped_column(Integer, default=0, server_default="0")
    total: Mapped[int] = mapped_column(Integer, default=0, server_default="0")
    error: Mapped[str | None] = mapped_column(Text)
    data: Mapped[dict[str, Any] | None] = mapped_column(JSONB)
    reviewer: Mapped[str | None] = mapped_column(Text)
    picture: Mapped[bytes | None] = mapped_column(LargeBinary, deferred=True)
    added_by_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL")
    )
    read_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, server_default=func.now()
    )

    added_by: Mapped[User | None] = relationship(lazy="joined")


class Skill(Base):
    """A folder of instructions, scripts, references and test cases (ADR 0047 D5, ADR 0049)."""

    __tablename__ = "skills"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    slug: Mapped[str] = mapped_column(CITEXT, unique=True)
    name: Mapped[str] = mapped_column(Text)
    description: Mapped[str] = mapped_column(Text, default="", server_default="")
    when_to_use: Mapped[str] = mapped_column(Text, default="", server_default="")
    # The organization owns it; the project is only a label.
    project_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("projects.id", ondelete="SET NULL")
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

    # Where it came from: the package and the skill's name there. None for the ones made here.
    pack_id: Mapped[str | None] = mapped_column(
        ForeignKey("skill_packs.id", ondelete="CASCADE"), index=True
    )
    pack_slug: Mapped[str | None] = mapped_column(Text)
    kind: Mapped[str | None] = mapped_column(Text)
    # Off, no agent loads it, whoever it is assigned to.
    allowed: Mapped[bool] = mapped_column(Boolean, default=True, server_default=true())

    project: Mapped[Project | None] = relationship(lazy="joined")
    created_by: Mapped[User | None] = relationship(lazy="joined")


class SkillVersion(Base):
    """One version of a skill's files. Agents load only the newest approved one."""

    __tablename__ = "skill_versions"
    __table_args__ = (UniqueConstraint("skill_id", "number"),)

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    skill_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("skills.id", ondelete="CASCADE"))
    number: Mapped[int] = mapped_column(Integer)
    # [{"path": "SKILL.md", "content": "..."}, ...]
    files: Mapped[list[dict[str, Any]]] = mapped_column(JSONB)
    note: Mapped[str] = mapped_column(Text, default="", server_default="")
    # The package's commit these files come from; None when someone wrote them here.
    commit: Mapped[str | None] = mapped_column(Text)
    status: Mapped[SkillStatus] = mapped_column(
        Enum(SkillStatus, name="skill_version_status"), default=SkillStatus.draft
    )
    created_by_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL")
    )
    decided_by_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL")
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, server_default=func.now()
    )
    decided_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    # The last test run, sent by the user's Claude (ADR 0047 D6).
    tests_passed: Mapped[int | None] = mapped_column(Integer)
    tests_total: Mapped[int | None] = mapped_column(Integer)
    test_log: Mapped[str | None] = mapped_column(Text)
    tested_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    # What people rewrote that its rules come from, and what was read and left no rule: ids of
    # `services/corrections.py`.
    corrections: Mapped[list[str]] = mapped_column(
        JSONB, default=list, server_default=text("'[]'::jsonb")
    )
    left_out: Mapped[list[str]] = mapped_column(
        JSONB, default=list, server_default=text("'[]'::jsonb")
    )

    created_by: Mapped[User | None] = relationship(foreign_keys=[created_by_id], lazy="joined")
    decided_by: Mapped[User | None] = relationship(foreign_keys=[decided_by_id], lazy="joined")


class SkillVector(Base):
    """One passage of a skill as a vector of the local search model (ADR 0080). `ref` is the
    slug of a skill, or `package/slug` if it comes from one, installed or not."""

    __tablename__ = "skill_vectors"

    ref: Mapped[str] = mapped_column(Text, primary_key=True)
    position: Mapped[int] = mapped_column(Integer, primary_key=True)
    text_hash: Mapped[str] = mapped_column(Text)
    model: Mapped[str] = mapped_column(Text)
    vector: Mapped[Any] = mapped_column(Vector())


class SkillAssignment(Base):
    """The agents that load a skill (its newest approved version)."""

    __tablename__ = "skill_assignments"

    skill_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("skills.id", ondelete="CASCADE"), primary_key=True
    )
    agent_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), primary_key=True, index=True
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, server_default=func.now()
    )
