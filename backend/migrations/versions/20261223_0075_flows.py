"""Flows as data and their versions

Revision ID: 0075
Revises: 0074
Create Date: 2026-12-23

RAD-113: a flow has stages with gates, branches and loop limits. One without a project is
a global template that a project may override with its own copy. Each version keeps its
definition; tickets follow the newest published one. Radicle never runs flows (RAD-205).
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "0075"
down_revision: str | None = "0074"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

status = postgresql.ENUM("draft", "published", name="flow_version_status", create_type=False)


def upgrade() -> None:
    status.create(op.get_bind())
    op.create_table(
        "flows",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column("slug", postgresql.CITEXT(), nullable=False),
        sa.Column("name", sa.Text(), nullable=False),
        sa.Column("description", sa.Text(), server_default="", nullable=False),
        sa.Column("ticket_type", sa.Text()),
        sa.Column("project_id", sa.Uuid(), sa.ForeignKey("projects.id", ondelete="CASCADE")),
        sa.Column("based_on_id", sa.Uuid(), sa.ForeignKey("flows.id", ondelete="SET NULL")),
        sa.Column("created_by_id", sa.Uuid(), sa.ForeignKey("users.id", ondelete="SET NULL")),
        sa.Column(
            "created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False
        ),
        sa.Column(
            "updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False
        ),
    )
    op.create_index(
        "uq_flows_global_slug",
        "flows",
        ["slug"],
        unique=True,
        postgresql_where=sa.text("project_id IS NULL"),
    )
    op.create_index(
        "uq_flows_project_slug",
        "flows",
        ["project_id", "slug"],
        unique=True,
        postgresql_where=sa.text("project_id IS NOT NULL"),
    )
    op.create_table(
        "flow_versions",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column(
            "flow_id", sa.Uuid(), sa.ForeignKey("flows.id", ondelete="CASCADE"), nullable=False
        ),
        sa.Column("number", sa.Integer(), nullable=False),
        sa.Column("definition", postgresql.JSONB(), nullable=False),
        sa.Column("note", sa.Text(), server_default="", nullable=False),
        sa.Column("status", status, nullable=False),
        sa.Column("created_by_id", sa.Uuid(), sa.ForeignKey("users.id", ondelete="SET NULL")),
        sa.Column("published_by_id", sa.Uuid(), sa.ForeignKey("users.id", ondelete="SET NULL")),
        sa.Column(
            "created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False
        ),
        sa.Column("published_at", sa.DateTime(timezone=True)),
        sa.UniqueConstraint("flow_id", "number"),
    )


def downgrade() -> None:
    op.drop_table("flow_versions")
    op.drop_index("uq_flows_project_slug", table_name="flows")
    op.drop_index("uq_flows_global_slug", table_name="flows")
    op.drop_table("flows")
    status.drop(op.get_bind())
