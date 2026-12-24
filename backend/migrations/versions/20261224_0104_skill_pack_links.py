"""Packages of skills added with a link to GitHub (RAD-210, ADR 0081)

Revision ID: 0104
Revises: 0103
Create Date: 2026-12-24
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "0104"
down_revision: str | None = "0103"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "skill_pack_links",
        sa.Column("id", sa.Text(), nullable=False),
        sa.Column("url", sa.Text(), nullable=False),
        sa.Column("repo", sa.Text(), nullable=False),
        sa.Column("ref", sa.Text(), nullable=False),
        sa.Column("folder", sa.Text(), nullable=False),
        sa.Column("state", sa.Text(), nullable=False),
        sa.Column("done", sa.Integer(), server_default="0", nullable=False),
        sa.Column("total", sa.Integer(), server_default="0", nullable=False),
        sa.Column("error", sa.Text(), nullable=True),
        sa.Column("data", postgresql.JSONB(), nullable=True),
        sa.Column("reviewer", sa.Text(), nullable=True),
        sa.Column("picture", sa.LargeBinary(), nullable=True),
        sa.Column("added_by_id", sa.UUID(), nullable=True),
        sa.Column(
            "read_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False
        ),
        sa.CheckConstraint(
            "state IN ('reading', 'ready', 'failed')", name=op.f("ck_skill_pack_links_state")
        ),
        sa.ForeignKeyConstraint(
            ["added_by_id"],
            ["users.id"],
            name=op.f("fk_skill_pack_links_added_by_id_users"),
            ondelete="SET NULL",
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_skill_pack_links")),
        sa.UniqueConstraint("repo", "ref", "folder", name=op.f("uq_skill_pack_links_repo")),
    )


def downgrade() -> None:
    # What was installed from a link stays: its skills are like the ones written here.
    op.execute(
        "UPDATE skills SET pack_id = NULL, pack_slug = NULL "
        "WHERE pack_id IN (SELECT id FROM skill_pack_links)"
    )
    op.execute("DELETE FROM skill_packs WHERE id IN (SELECT id FROM skill_pack_links)")
    op.drop_table("skill_pack_links")
