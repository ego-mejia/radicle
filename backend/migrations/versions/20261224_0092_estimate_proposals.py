"""Proposed estimates

Revision ID: 0092
Revises: 0091
Create Date: 2026-12-24

RAD-190 (ADR 0069): new estimates that wait for a person in To approve, one per ticket.
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0092"
down_revision: str | None = "0091"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

STATUS = sa.Enum("proposed", "approved", "rejected", name="estimate_proposal_status")


def upgrade() -> None:
    op.create_table(
        "estimate_proposals",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column(
            "ticket_id",
            sa.Uuid(),
            sa.ForeignKey("tickets.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("from_hours", sa.Numeric(7, 2)),
        sa.Column("to_hours", sa.Numeric(7, 2), nullable=False),
        sa.Column("agent_minutes", sa.Integer(), nullable=False),
        sa.Column("agent_minutes_max", sa.Integer(), nullable=False),
        sa.Column("reason", sa.Text(), nullable=False),
        sa.Column("status", STATUS, nullable=False),
        sa.Column("proposed_by_id", sa.Uuid(), sa.ForeignKey("users.id", ondelete="SET NULL")),
        sa.Column("decided_by_id", sa.Uuid(), sa.ForeignKey("users.id", ondelete="SET NULL")),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.Column("decided_at", sa.DateTime(timezone=True)),
    )
    op.create_index("ix_estimate_proposals_ticket", "estimate_proposals", ["ticket_id"])
    op.create_index(
        "uq_estimate_proposals_waiting",
        "estimate_proposals",
        ["ticket_id"],
        unique=True,
        postgresql_where=sa.text("status = 'proposed'"),
    )


def downgrade() -> None:
    op.drop_table("estimate_proposals")
    STATUS.drop(op.get_bind())
