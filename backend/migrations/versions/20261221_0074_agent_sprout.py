"""Each agent's sprout

Revision ID: 0074
Revises: 0073
Create Date: 2026-12-21

ADR 0050: agents are drawn like Radi, each with its own sprout (leaves, bolt, pixels,
magnifier, feather or fan). Null means the one its role suggests.
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0074"
down_revision: str | None = "0073"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column("agent_profiles", sa.Column("sprout", sa.Text(), nullable=True))


def downgrade() -> None:
    op.drop_column("agent_profiles", "sprout")
