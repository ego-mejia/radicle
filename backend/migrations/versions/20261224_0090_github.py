"""GitHub in a project

Revision ID: 0090
Revises: 0089
Create Date: 2026-12-24

RAD-198 (ADR 0067): the repos connected to GitHub, their issues and pull requests, and the
tickets they are linked to.
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "0090"
down_revision: str | None = "0089"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def _moment(name: str, *, nullable: bool = True) -> sa.Column[sa.DateTime]:
    return sa.Column(name, sa.DateTime(timezone=True), nullable=nullable)


def _created() -> sa.Column[sa.DateTime]:
    now = sa.text("now()")
    return sa.Column("created_at", sa.DateTime(timezone=True), server_default=now, nullable=False)


def _person(name: str) -> sa.Column[sa.Uuid]:
    return sa.Column(name, sa.Uuid(), sa.ForeignKey("users.id", ondelete="SET NULL"))


def upgrade() -> None:
    op.create_table(
        "github_connections",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column(
            "repo_id",
            sa.Uuid(),
            sa.ForeignKey("project_repos.id", ondelete="CASCADE"),
            nullable=False,
            unique=True,
        ),
        sa.Column("github_id", sa.BigInteger(), nullable=False),
        sa.Column("full_name", sa.Text(), nullable=False),
        sa.Column("private", sa.Boolean(), nullable=False),
        sa.Column("token_encrypted", sa.Text(), nullable=False),
        sa.Column("login", sa.Text(), nullable=False),
        sa.Column("broad", sa.Boolean(), server_default=sa.false(), nullable=False),
        sa.Column("webhook_secret_encrypted", sa.Text()),
        sa.Column("issues_to_inbox", sa.Boolean(), server_default=sa.true(), nullable=False),
        sa.Column("branches", postgresql.JSONB()),
        _moment("changed_to"),
        _moment("synced_at"),
        sa.Column("problem", sa.Text()),
        _person("connected_by_id"),
        _created(),
    )
    op.create_table(
        "github_items",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column(
            "connection_id",
            sa.Uuid(),
            sa.ForeignKey("github_connections.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("number", sa.Integer(), nullable=False),
        *(
            sa.Column(name, sa.Text(), nullable=False)
            for name in ("kind", "state", "title", "url", "author")
        ),
        sa.Column("draft", sa.Boolean(), server_default=sa.false(), nullable=False),
        sa.Column("branch", sa.Text()),
        sa.Column("base", sa.Text()),
        _moment("opened_at", nullable=False),
        _moment("changed_at", nullable=False),
        _moment("closed_at"),
        sa.UniqueConstraint("connection_id", "number", name="uq_github_items_number"),
    )
    op.create_table(
        "github_links",
        sa.Column(
            "ticket_id",
            sa.Uuid(),
            sa.ForeignKey("tickets.id", ondelete="CASCADE"),
            primary_key=True,
        ),
        sa.Column(
            "item_id",
            sa.Uuid(),
            sa.ForeignKey("github_items.id", ondelete="CASCADE"),
            primary_key=True,
            index=True,
        ),
        _person("created_by_id"),
        _created(),
    )


def downgrade() -> None:
    for name in ("github_links", "github_items", "github_connections"):
        op.drop_table(name)
