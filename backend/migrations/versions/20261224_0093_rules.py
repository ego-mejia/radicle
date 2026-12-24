"""The rule document type (RAD-191, ADR 0070)

Revision ID: 0093
Revises: 0092
Create Date: 2026-12-24
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0093"
down_revision: str | None = "0092"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    # An admin may have added a type with this key already: theirs stays.
    op.execute(
        "INSERT INTO folio_doc_types (key, name, position) "
        "SELECT 'rule', 'Rule', coalesce(max(position), -1) + 1 FROM folio_doc_types "
        "ON CONFLICT (key) DO NOTHING"
    )


def downgrade() -> None:
    op.execute(sa.text("DELETE FROM folio_doc_types WHERE key = 'rule'"))
