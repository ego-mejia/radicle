"""The plan of a milestone: a Docs page (RAD-212, ADR 0083)

Revision ID: 0106
Revises: 0105
Create Date: 2026-12-24
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0106"
down_revision: str | None = "0105"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "folio_milestone_plans",
        sa.Column("milestone_id", sa.UUID(), nullable=False),
        sa.Column("node_id", sa.UUID(), nullable=False),
        sa.Column("created_by", sa.UUID(), nullable=True),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.ForeignKeyConstraint(
            ["milestone_id"],
            ["milestones.id"],
            name=op.f("fk_folio_milestone_plans_milestone_id_milestones"),
            ondelete="CASCADE",
        ),
        sa.ForeignKeyConstraint(
            ["node_id"],
            ["folio_nodes.id"],
            name=op.f("fk_folio_milestone_plans_node_id_folio_nodes"),
            ondelete="CASCADE",
        ),
        sa.ForeignKeyConstraint(
            ["created_by"],
            ["users.id"],
            name=op.f("fk_folio_milestone_plans_created_by_users"),
            ondelete="SET NULL",
        ),
        sa.PrimaryKeyConstraint("milestone_id", name=op.f("pk_folio_milestone_plans")),
        sa.UniqueConstraint("node_id", name=op.f("uq_folio_milestone_plans_node_id")),
    )
    # An admin may have added a type with this key already: theirs stays.
    op.execute(
        "INSERT INTO folio_doc_types (key, name, position) "
        "SELECT 'plan', 'Plan', coalesce(max(position), -1) + 1 FROM folio_doc_types "
        "ON CONFLICT (key) DO NOTHING"
    )


def downgrade() -> None:
    op.execute(sa.text("DELETE FROM folio_doc_types WHERE key = 'plan'"))
    op.drop_table("folio_milestone_plans")
