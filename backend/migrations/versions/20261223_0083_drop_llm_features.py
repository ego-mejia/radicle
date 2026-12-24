"""Drop what the AI features kept

Revision ID: 0083
Revises: 0079
Create Date: 2026-12-23

RAD-213, ADR 0057: Radicle calls no language model. The provider with its encrypted key,
the calls it logged, the docs chat, Radi's model and each space's AI switch go away. So do
the vectors the provider made (the local model makes them again) and the chat block of the
saved homes. The downgrade brings the tables back empty.
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "0083"
down_revision: str | None = "0079"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

PROVIDER = postgresql.ENUM(
    "none",
    "anthropic",
    "openai",
    "openai_compatible",
    "ollama",
    name="ai_provider",
    create_type=False,
)
ROLE = postgresql.ENUM("user", "assistant", name="folio_chat_role", create_type=False)
FEEDBACK = postgresql.ENUM("up", "down", name="folio_chat_feedback", create_type=False)


def _created(name: str = "created_at") -> sa.Column[sa.DateTime]:
    return sa.Column(name, sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False)


def _user(name: str, ondelete: str, nullable: bool) -> sa.Column[sa.Uuid]:
    return sa.Column(
        name, sa.Uuid(), sa.ForeignKey("users.id", ondelete=ondelete), nullable=nullable
    )


def upgrade() -> None:
    op.drop_table("folio_chat_messages")
    op.drop_table("folio_chat_sessions")
    op.drop_table("ai_calls")
    op.drop_table("ai_settings")
    for kind in (FEEDBACK, ROLE, PROVIDER):
        kind.drop(op.get_bind())
    op.drop_column("folio_spaces", "ai_enabled")
    op.execute("DELETE FROM instance_settings WHERE key = 'assistant'")
    op.execute(
        "UPDATE folio_chunks SET embedding = NULL, embedding_dims = NULL, "
        "embedding_model = NULL, embedded_at = NULL WHERE embedding_model LIKE 'provider:%'"
    )
    op.execute(
        "UPDATE folio_home_layouts SET layout = jsonb_set(layout, '{blocks}', "
        "jsonb_path_query_array(layout, '$.blocks[*] ? (@.type != \"chat\")')) "
        "WHERE jsonb_path_exists(layout, '$.blocks[*] ? (@.type == \"chat\")')"
    )


def downgrade() -> None:
    op.add_column(
        "folio_spaces",
        sa.Column("ai_enabled", sa.Boolean(), server_default="true", nullable=False),
    )
    for kind in (PROVIDER, ROLE, FEEDBACK):
        kind.create(op.get_bind())
    op.create_table(
        "ai_settings",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("provider", PROVIDER, nullable=False, server_default="none"),
        sa.Column("chat_model", sa.Text(), nullable=True),
        sa.Column("embedding_model", sa.Text(), nullable=True),
        sa.Column("embedding_dimensions", sa.Integer(), nullable=True),
        sa.Column("base_url", sa.Text(), nullable=True),
        sa.Column("api_key_encrypted", sa.Text(), nullable=True),
        sa.Column(
            "features", postgresql.JSONB(), nullable=False, server_default=sa.text("'{}'::jsonb")
        ),
        _user("updated_by", "SET NULL", True),
        _created("updated_at"),
        sa.CheckConstraint("id = 1", name="ck_ai_settings_single_row"),
    )
    op.create_table(
        "ai_calls",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column("app", sa.Text(), nullable=False),
        sa.Column("feature", sa.Text(), nullable=False),
        _user("user_id", "SET NULL", True),
        sa.Column("provider", sa.Text(), nullable=False),
        sa.Column("model", sa.Text(), nullable=False),
        sa.Column("input_tokens", sa.Integer(), server_default="0", nullable=False),
        sa.Column("output_tokens", sa.Integer(), server_default="0", nullable=False),
        sa.Column("latency_ms", sa.Integer(), server_default="0", nullable=False),
        sa.Column("ok", sa.Boolean(), server_default="true", nullable=False),
        _created(),
    )
    op.create_index("ix_ai_calls_created_at", "ai_calls", ["created_at"])
    op.create_table(
        "folio_chat_sessions",
        sa.Column("id", sa.Uuid(), primary_key=True),
        _user("user_id", "CASCADE", False),
        sa.Column("title", sa.Text(), server_default="", nullable=False),
        _created(),
        _created("updated_at"),
    )
    op.create_index("ix_folio_chat_sessions_user", "folio_chat_sessions", ["user_id", "updated_at"])
    op.create_table(
        "folio_chat_messages",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column(
            "session_id",
            sa.Uuid(),
            sa.ForeignKey("folio_chat_sessions.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("role", ROLE, nullable=False),
        sa.Column("content", sa.Text(), nullable=False),
        sa.Column("citations", postgresql.JSONB(), nullable=False),
        sa.Column("retrieval", postgresql.JSONB(), nullable=False),
        sa.Column("feedback", FEEDBACK, nullable=True),
        sa.Column("feedback_note", sa.Text(), nullable=True),
        sa.Column("input_tokens", sa.Integer(), nullable=False),
        sa.Column("output_tokens", sa.Integer(), nullable=False),
        sa.Column("latency_ms", sa.Integer(), nullable=False),
        _created(),
    )
    op.create_index(
        "ix_folio_chat_messages_session", "folio_chat_messages", ["session_id", "created_at"]
    )
