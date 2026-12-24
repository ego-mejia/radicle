"""Cleanup plans, and where a merged page went

Revision ID: 0099
Revises: 0098
Create Date: 2026-12-24

RAD-195 (ADR 0077): a plan to tidy a space waits for a person in To approve. A page merged
into another goes to the trash and its links lead to the one that stays.
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "0099"
down_revision: str | None = "0098"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

STATUS = ("pending", "applied", "discarded", "undone", "superseded")


def upgrade() -> None:
    op.create_table(
        "folio_cleanups",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column(
            "space_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("folio_spaces.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("status", sa.Enum(*STATUS, name="folio_cleanup_status"), nullable=False),
        sa.Column("summary", sa.Text(), server_default="", nullable=False),
        sa.Column("pages", sa.BigInteger(), nullable=False),
        sa.Column("changes", postgresql.JSONB(astext_type=sa.Text()), nullable=False),
        sa.Column(
            "proposed_by",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("users.id"),
            nullable=False,
        ),
        sa.Column(
            "created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False
        ),
        sa.Column("decided_by", postgresql.UUID(as_uuid=True), sa.ForeignKey("users.id")),
        sa.Column("decided_at", sa.DateTime(timezone=True)),
        sa.Column("comment", sa.Text()),
    )
    op.create_index("ix_folio_cleanups_space", "folio_cleanups", ["space_id", "created_at"])
    op.add_column("folio_nodes", sa.Column("merged_into", postgresql.UUID(as_uuid=True)))
    op.create_foreign_key(
        "fk_folio_nodes_merged_into",
        "folio_nodes",
        "folio_nodes",
        ["merged_into"],
        ["id"],
        ondelete="SET NULL",
    )


def downgrade() -> None:
    op.drop_constraint("fk_folio_nodes_merged_into", "folio_nodes", type_="foreignkey")
    op.drop_column("folio_nodes", "merged_into")
    op.drop_index("ix_folio_cleanups_space", table_name="folio_cleanups")
    op.drop_table("folio_cleanups")
    sa.Enum(name="folio_cleanup_status").drop(op.get_bind())
