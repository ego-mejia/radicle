"""A run may follow its own copy of the flow (RAD-201, ADR 0072)

Revision ID: 0095
Revises: 0094
Create Date: 2026-12-24
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "0095"
down_revision: str | None = "0094"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column("flow_runs", sa.Column("definition", postgresql.JSONB(), nullable=True))


def downgrade() -> None:
    op.drop_column("flow_runs", "definition")
