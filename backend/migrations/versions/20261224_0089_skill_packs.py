"""Packages of skills

Revision ID: 0089
Revises: 0088
Create Date: 2026-12-24

RAD-194 (ADR 0066): the packages installed from GitHub, which skills came with them, what each
skill is for, and whether agents may load it.
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0089"
down_revision: str | None = "0088"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    now = sa.text("now()")
    op.create_table(
        "skill_packs",
        sa.Column("id", sa.Text(), primary_key=True),
        sa.Column("repo", sa.Text(), nullable=False),
        sa.Column("commit", sa.Text(), nullable=False),
        sa.Column("installed_by_id", sa.Uuid(), sa.ForeignKey("users.id", ondelete="SET NULL")),
        sa.Column("installed_at", sa.DateTime(timezone=True), server_default=now, nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=now, nullable=False),
    )
    op.add_column("skills", sa.Column("pack_id", sa.Text(), nullable=True))
    op.add_column("skills", sa.Column("pack_slug", sa.Text(), nullable=True))
    op.add_column("skills", sa.Column("kind", sa.Text(), nullable=True))
    op.add_column(
        "skills", sa.Column("allowed", sa.Boolean(), server_default=sa.true(), nullable=False)
    )
    op.create_foreign_key(
        "skills_pack_id_fkey", "skills", "skill_packs", ["pack_id"], ["id"], ondelete="CASCADE"
    )
    op.create_index("ix_skills_pack_id", "skills", ["pack_id"])
    op.add_column("skill_versions", sa.Column("commit", sa.Text(), nullable=True))


def downgrade() -> None:
    op.drop_column("skill_versions", "commit")
    op.drop_index("ix_skills_pack_id", table_name="skills")
    op.drop_constraint("skills_pack_id_fkey", "skills", type_="foreignkey")
    for name in ("allowed", "kind", "pack_slug", "pack_id"):
        op.drop_column("skills", name)
    op.drop_table("skill_packs")
