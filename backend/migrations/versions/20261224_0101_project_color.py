"""The color of each project

Revision ID: 0101
Revises: 0100
Create Date: 2026-12-24

RAD-207: the name of a color of the palette. The projects there are take one each, oldest
first, so the first nine tell each other apart.
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0101"
down_revision: str | None = "0100"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

PALETTE = "lime,blue,orange,violet,teal,magenta,amber,red,gray"


def upgrade() -> None:
    op.add_column("projects", sa.Column("color", sa.Text(), server_default="lime", nullable=False))
    op.execute(
        sa.text(
            "UPDATE projects p SET color = (string_to_array(:palette, ','))[1 + n.place % 9] "
            "FROM (SELECT id, row_number() OVER (ORDER BY created_at, id) - 1 AS place "
            "FROM projects) n WHERE n.id = p.id"
        ).bindparams(palette=PALETTE)
    )


def downgrade() -> None:
    op.drop_column("projects", "color")
