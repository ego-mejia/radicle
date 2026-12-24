"""Views put together in a chat, saved and shared

Revision ID: 0097
Revises: 0096
Create Date: 2026-12-24

RAD-178 (ADR 0075): the blocks of a view and what each one asks for, never its numbers, and
who may open it.
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "0097"
down_revision: str | None = "0096"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def _ref(name: str, target: str, *, nullable: bool = False) -> sa.Column[sa.Uuid]:
    return sa.Column(name, sa.Uuid(), sa.ForeignKey(target, ondelete="CASCADE"), nullable=nullable)


def upgrade() -> None:
    now = sa.func.now()
    op.create_table(
        "custom_views",
        sa.Column("id", sa.Uuid(), primary_key=True),
        _ref("owner_id", "users.id"),
        sa.Column("title", sa.Text(), nullable=False),
        sa.Column("description", sa.Text(), server_default="", nullable=False),
        sa.Column("range", sa.Text(), server_default="week", nullable=False),
        sa.Column("query", sa.Text(), nullable=True),
        sa.Column("blocks", postgresql.JSONB(astext_type=sa.Text()), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=now, nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=now, nullable=False),
    )
    op.create_index("ix_custom_views_owner_id", "custom_views", ["owner_id"])
    op.create_table(
        "custom_view_shares",
        sa.Column("id", sa.Uuid(), primary_key=True),
        _ref("view_id", "custom_views.id"),
        _ref("user_id", "users.id", nullable=True),
        _ref("project_id", "projects.id", nullable=True),
        sa.CheckConstraint(
            "(project_id IS NULL) <> (user_id IS NULL)", name="ck_custom_view_shares_one"
        ),
    )
    for who in ("user", "project"):
        op.create_index(
            f"ux_custom_view_shares_{who}",
            "custom_view_shares",
            ["view_id", f"{who}_id"],
            unique=True,
        )
        op.create_index(f"ix_custom_view_shares_{who}_id", "custom_view_shares", [f"{who}_id"])


def downgrade() -> None:
    op.drop_table("custom_view_shares")
    op.drop_table("custom_views")
