"""Covers for Docs spaces and pages

Revision ID: 0082
Revises: 0083
Create Date: 2026-12-23

RAD-186 (ADR 0060): a cover is a preset from the catalog or an Unsplash photo, kept in
`cover`, or an uploaded image, still in `cover_asset_id`. A space's own images hang from
the space, not from a page.
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "0082"
down_revision: str | None = "0083"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column("folio_spaces", sa.Column("cover", postgresql.JSONB(), nullable=True))
    op.add_column("folio_nodes", sa.Column("cover", postgresql.JSONB(), nullable=True))
    op.add_column(
        "folio_assets",
        sa.Column(
            "space_id",
            sa.Uuid(),
            sa.ForeignKey("folio_spaces.id", ondelete="CASCADE"),
            nullable=True,
        ),
    )
    op.create_index("ix_folio_assets_space_id", "folio_assets", ["space_id"])


def downgrade() -> None:
    op.drop_index("ix_folio_assets_space_id", table_name="folio_assets")
    op.drop_column("folio_assets", "space_id")
    op.drop_column("folio_nodes", "cover")
    op.drop_column("folio_spaces", "cover")
