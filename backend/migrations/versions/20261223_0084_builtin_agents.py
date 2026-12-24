"""Agents that come with Radicle

Revision ID: 0084
Revises: 0078
Create Date: 2026-12-23

ADR 0056: the key of the catalog folder a built-in agent came from. Null for the agents
people create.
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0084"
down_revision: str | None = "0078"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column("agent_profiles", sa.Column("builtin", sa.Text(), nullable=True))
    op.create_index("uq_agent_profiles_builtin", "agent_profiles", ["builtin"], unique=True)


def downgrade() -> None:
    op.drop_index("uq_agent_profiles_builtin", table_name="agent_profiles")
    op.drop_column("agent_profiles", "builtin")
