"""Minutes with agents and the wave of a ticket

Revision ID: 0087
Revises: 0080
Create Date: 2026-12-23

RAD-214 (ADR 0061): a ticket keeps how long it takes with agents, likely and up to, and the
wave someone moved it to. Without a wave it follows its blocking links.
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0087"
down_revision: str | None = "0080"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

COLUMNS = (
    ("agent_minutes", sa.Integer()),
    ("agent_minutes_max", sa.Integer()),
    ("wave", sa.SmallInteger()),
)


def upgrade() -> None:
    for name, kind in COLUMNS:
        op.add_column("tickets", sa.Column(name, kind, nullable=True))


def downgrade() -> None:
    for name, _ in reversed(COLUMNS):
        op.drop_column("tickets", name)
