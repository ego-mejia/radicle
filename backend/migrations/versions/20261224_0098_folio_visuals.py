"""Each visual of a page in the search index, and the Visual document type

Revision ID: 0098
Revises: 0097
Create Date: 2026-12-24

RAD-204 (ADR 0076): a diagram, image, chart or SVG gets its own entry, next to the page's
sections. Pages published before get theirs from the catch-up job, every 10 minutes.
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "0098"
down_revision: str | None = "0097"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column(
        "folio_chunks",
        sa.Column("visual", postgresql.JSONB(astext_type=sa.Text()), nullable=True),
    )
    # An admin may have added a type with this key already: theirs stays.
    op.execute(
        "INSERT INTO folio_doc_types (key, name, position) "
        "SELECT 'visual', 'Visual', coalesce(max(position), -1) + 1 FROM folio_doc_types "
        "ON CONFLICT (key) DO NOTHING"
    )


def downgrade() -> None:
    op.execute("DELETE FROM folio_doc_types WHERE key = 'visual'")
    # Without the column they would read as sections and repeat the page's text.
    op.execute("DELETE FROM folio_chunks WHERE visual IS NOT NULL")
    op.drop_column("folio_chunks", "visual")
