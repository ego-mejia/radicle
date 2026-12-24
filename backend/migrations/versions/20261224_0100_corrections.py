"""What people rewrote of what an agent wrote

Revision ID: 0100
Revises: 0099
Create Date: 2026-12-24

RAD-196 (ADR 0078): whether a change to a ticket or a page came through an API token, and the
corrections each version of a skill comes from, and the ones whoever wrote it left out. What was
written before says it did not: only the agents of that time are known by their account.
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "0100"
down_revision: str | None = "0099"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    for table in ("ticket_events", "folio_versions"):
        op.add_column(
            table,
            sa.Column("by_token", sa.Boolean(), server_default=sa.false(), nullable=False),
        )
    for column in ("corrections", "left_out"):
        op.add_column(
            "skill_versions",
            sa.Column(
                column,
                postgresql.JSONB(astext_type=sa.Text()),
                server_default=sa.text("'[]'::jsonb"),
                nullable=False,
            ),
        )


def downgrade() -> None:
    for column in ("left_out", "corrections"):
        op.drop_column("skill_versions", column)
    for table in ("folio_versions", "ticket_events"):
        op.drop_column(table, "by_token")
