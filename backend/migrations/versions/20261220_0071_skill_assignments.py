"""Skill assignments

Revision ID: 0071
Revises: 0070
Create Date: 2026-12-20

ADR 0049: the agents that load each skill's newest approved version.
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0071"
down_revision: str | None = "0070"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "skill_assignments",
        sa.Column(
            "skill_id",
            sa.Uuid(),
            sa.ForeignKey("skills.id", ondelete="CASCADE"),
            primary_key=True,
        ),
        sa.Column(
            "agent_id", sa.Uuid(), sa.ForeignKey("users.id", ondelete="CASCADE"), primary_key=True
        ),
        sa.Column(
            "created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False
        ),
    )
    op.create_index("ix_skill_assignments_agent_id", "skill_assignments", ["agent_id"])


def downgrade() -> None:
    op.drop_index("ix_skill_assignments_agent_id", table_name="skill_assignments")
    op.drop_table("skill_assignments")
