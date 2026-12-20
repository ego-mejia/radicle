"""Prompt eval cases and results

Revision ID: 0072
Revises: 0071
Create Date: 2026-12-20

ADR 0049: each agent's eval set, and the last result of each case per prompt version.
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0072"
down_revision: str | None = "0071"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "prompt_eval_cases",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column(
            "agent_id", sa.Uuid(), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False
        ),
        sa.Column("name", sa.Text(), nullable=False),
        sa.Column("input", sa.Text(), nullable=False),
        sa.Column("expected", sa.Text(), server_default="", nullable=False),
        sa.Column(
            "created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False
        ),
    )
    op.create_index("ix_prompt_eval_cases_agent_id", "prompt_eval_cases", ["agent_id"])
    op.create_table(
        "prompt_eval_results",
        sa.Column(
            "case_id",
            sa.Uuid(),
            sa.ForeignKey("prompt_eval_cases.id", ondelete="CASCADE"),
            primary_key=True,
        ),
        sa.Column(
            "version_id",
            sa.Uuid(),
            sa.ForeignKey("agent_prompt_versions.id", ondelete="CASCADE"),
            primary_key=True,
        ),
        sa.Column("passed", sa.Boolean(), nullable=False),
        sa.Column("output", sa.Text(), server_default="", nullable=False),
        sa.Column(
            "ran_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False
        ),
    )
    op.create_index("ix_prompt_eval_results_version_id", "prompt_eval_results", ["version_id"])


def downgrade() -> None:
    op.drop_index("ix_prompt_eval_results_version_id", table_name="prompt_eval_results")
    op.drop_table("prompt_eval_results")
    op.drop_index("ix_prompt_eval_cases_agent_id", table_name="prompt_eval_cases")
    op.drop_table("prompt_eval_cases")
