"""Local embedding models

Revision ID: 0077
Revises: 0075
Create Date: 2026-12-23

RAD-203: Docs search embeds on this machine with a model the admin downloads. Each model
the admin asked for has a row; at most one is active. A chunk records which model made its
vector, so a search only compares vectors from the same model. Chunks embedded before this
came from the AI provider.
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "0077"
down_revision: str | None = "0075"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "embedding_models",
        sa.Column("model_id", sa.Text(), primary_key=True),
        sa.Column("state", sa.Text(), nullable=False, server_default="queued"),
        sa.Column("error", sa.Text(), nullable=True),
        sa.Column("active", sa.Boolean(), nullable=False, server_default="false"),
        sa.Column("downloaded_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column(
            "updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()
        ),
        sa.Column(
            "updated_by",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("users.id", ondelete="SET NULL"),
            nullable=True,
        ),
        sa.CheckConstraint(
            "state IN ('queued', 'downloading', 'ready', 'failed')",
            name="ck_embedding_models_state",
        ),
    )
    op.create_index(
        "ux_embedding_models_active",
        "embedding_models",
        ["active"],
        unique=True,
        postgresql_where=sa.text("active"),
    )
    op.add_column("folio_chunks", sa.Column("embedding_model", sa.Text(), nullable=True))
    op.execute(
        "UPDATE folio_chunks SET embedding_model = 'provider:' || coalesce("
        "(SELECT embedding_model FROM ai_settings WHERE id = 1), '') "
        "WHERE embedding IS NOT NULL"
    )


def downgrade() -> None:
    op.drop_column("folio_chunks", "embedding_model")
    op.drop_index("ux_embedding_models_active", table_name="embedding_models")
    op.drop_table("embedding_models")
