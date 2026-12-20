"""Agent prompt versions

Revision ID: 0069
Revises: 0068
Create Date: 2026-12-20

ADR 0049: each agent's prompt has numbered versions. A version is proposed, then a person
approves or rejects it; the one in use is the newest approved.
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "0069"
down_revision: str | None = "0068"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

status = postgresql.ENUM(
    "proposed", "approved", "rejected", name="agent_prompt_status", create_type=False
)


def upgrade() -> None:
    status.create(op.get_bind())
    op.create_table(
        "agent_prompt_versions",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column(
            "agent_id", sa.Uuid(), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False
        ),
        sa.Column("number", sa.Integer(), nullable=False),
        sa.Column("body", sa.Text(), nullable=False),
        sa.Column("note", sa.Text(), server_default="", nullable=False),
        sa.Column("status", status, nullable=False),
        sa.Column("proposed_by_id", sa.Uuid(), sa.ForeignKey("users.id", ondelete="SET NULL")),
        sa.Column("decided_by_id", sa.Uuid(), sa.ForeignKey("users.id", ondelete="SET NULL")),
        sa.Column(
            "created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False
        ),
        sa.Column("decided_at", sa.DateTime(timezone=True), nullable=True),
        sa.UniqueConstraint("agent_id", "number"),
    )


def downgrade() -> None:
    op.drop_table("agent_prompt_versions")
    status.drop(op.get_bind())
