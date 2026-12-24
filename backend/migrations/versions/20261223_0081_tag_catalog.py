"""A project's own tag catalog

Revision ID: 0081
Revises: 0084
Create Date: 2026-12-23

RAD-200: each tag says what it means and the rules for when a ticket takes it. A project
reads its template's catalog and adds its own entries here, as
[{"tag": ..., "description": ..., "rules": [...]}]. The template's catalog lives in its
config, so templates need no new column.
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "0081"
down_revision: str | None = "0084"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column(
        "projects",
        sa.Column("tag_catalog", postgresql.JSONB(), nullable=False, server_default="[]"),
    )


def downgrade() -> None:
    op.drop_column("projects", "tag_catalog")
