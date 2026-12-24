"""Saved and shared tables of projects

Revision ID: 0088
Revises: 0087
Create Date: 2026-12-23

RAD-188 (ADR 0064): a table of projects with dates that someone saves with a name and shares
with people, groups or a public link they can revoke.
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "0088"
down_revision: str | None = "0087"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def _ref(name: str, target: str, ondelete: str, *, nullable: bool = True) -> sa.Column[sa.Uuid]:
    return sa.Column(name, sa.Uuid(), sa.ForeignKey(target, ondelete=ondelete), nullable=nullable)


def upgrade() -> None:
    now = sa.func.now()
    op.create_table(
        "planning_views",
        sa.Column("id", sa.Uuid(), primary_key=True),
        _ref("owner_id", "users.id", "CASCADE", nullable=False),
        sa.Column("name", sa.Text(), nullable=False),
        sa.Column(
            "config", postgresql.JSONB(astext_type=sa.Text()), server_default="{}", nullable=False
        ),
        sa.Column("public_token", sa.Text(), nullable=True),
        _ref("public_by", "users.id", "SET NULL"),
        sa.Column("public_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=now, nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=now, nullable=False),
    )
    op.create_index("ix_planning_views_owner_id", "planning_views", ["owner_id"])
    op.create_index(
        "ux_planning_views_public_token", "planning_views", ["public_token"], unique=True
    )
    op.create_table(
        "planning_view_shares",
        sa.Column("id", sa.Uuid(), primary_key=True),
        _ref("view_id", "planning_views.id", "CASCADE", nullable=False),
        _ref("user_id", "users.id", "CASCADE"),
        _ref("group_id", "groups.id", "CASCADE"),
        sa.Column("can_edit", sa.Boolean(), server_default="false", nullable=False),
        sa.CheckConstraint(
            "(group_id IS NULL) <> (user_id IS NULL)", name="ck_planning_view_shares_one"
        ),
    )
    for who in ("user", "group"):
        op.create_index(
            f"ux_planning_view_shares_{who}",
            "planning_view_shares",
            ["view_id", f"{who}_id"],
            unique=True,
        )
        op.create_index(f"ix_planning_view_shares_{who}_id", "planning_view_shares", [f"{who}_id"])


def downgrade() -> None:
    op.drop_table("planning_view_shares")
    op.drop_table("planning_views")
