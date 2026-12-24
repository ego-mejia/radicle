"""Flow runs and their steps

Revision ID: 0079
Revises: 0081
Create Date: 2026-12-23

RAD-114 (ADR 0055): a run of a published flow version on a ticket, and one row per pass
through a stage. Radicle records them; the connected agents move them over MCP.
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "0079"
down_revision: str | None = "0081"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

RUN = ("active", "done", "cancelled")
STEP = ("ready", "running", "asking", "review", "approval", "done", "returned", "cancelled")
run_status = postgresql.ENUM(*RUN, name="flow_run_status", create_type=False)
step_status = postgresql.ENUM(*STEP, name="flow_step_status", create_type=False)


def _fk(name: str, table: str, *, required: bool = True) -> sa.Column:
    gone = "CASCADE" if required else "SET NULL"
    return sa.Column(
        name, sa.Uuid(), sa.ForeignKey(f"{table}.id", ondelete=gone), nullable=not required
    )


def _at(name: str, *, now: bool = False) -> sa.Column:
    if now:
        return sa.Column(
            name, sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False
        )
    return sa.Column(name, sa.DateTime(timezone=True))


def _text(name: str) -> sa.Column:
    return sa.Column(name, sa.Text(), server_default="", nullable=False)


def upgrade() -> None:
    run_status.create(op.get_bind())
    step_status.create(op.get_bind())
    op.create_table(
        "flow_runs",
        sa.Column("id", sa.Uuid(), primary_key=True),
        _fk("ticket_id", "tickets"),
        _fk("version_id", "flow_versions"),
        sa.Column("status", run_status, nullable=False),
        sa.Column("stage", sa.Text()),
        _fk("started_by_id", "users", required=False),
        _at("created_at", now=True),
        _at("updated_at", now=True),
        _at("finished_at"),
    )
    op.create_index("ix_flow_runs_ticket_id", "flow_runs", ["ticket_id"])
    active = sa.text("status = 'active'")
    op.create_index(
        "uq_flow_runs_active", "flow_runs", ["ticket_id"], unique=True, postgresql_where=active
    )
    op.create_table(
        "flow_steps",
        sa.Column("id", sa.Uuid(), primary_key=True),
        _fk("run_id", "flow_runs"),
        sa.Column("number", sa.Integer(), nullable=False),
        sa.Column("stage", sa.Text(), nullable=False),
        sa.Column("status", step_status, nullable=False),
        _fk("assignee_id", "users", required=False),
        _text("notice"),
        sa.Column("edge", sa.Integer()),
        sa.Column("outcome", sa.Text()),
        _text("summary"),
        sa.Column("questions", postgresql.JSONB(), server_default="[]", nullable=False),
        _fk("decided_by_id", "users", required=False),
        _text("decision_note"),
        _at("created_at", now=True),
        _at("started_at"),
        _at("finished_at"),
        _at("decided_at"),
        sa.UniqueConstraint("run_id", "number"),
    )


def downgrade() -> None:
    op.drop_table("flow_steps")
    op.drop_index("uq_flow_runs_active", table_name="flow_runs")
    op.drop_index("ix_flow_runs_ticket_id", table_name="flow_runs")
    op.drop_table("flow_runs")
    step_status.drop(op.get_bind())
    run_status.drop(op.get_bind())
