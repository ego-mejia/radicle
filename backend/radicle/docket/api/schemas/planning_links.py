from datetime import date, datetime

from radicle.docket.api.schemas.planning_table import Column, State
from radicle.docket.db.models import ProjectColor
from radicle.platform.api.schemas import Output


class PublicPlanRow(Output):
    """A row for a stranger: only the view's columns, and names without handles."""

    project_key: str
    project_name: str
    project_color: ProjectColor
    lead: str | None = None
    start: date | None = None
    end: date | None = None
    percent: float | None = None
    state: State | None = None
    next_milestone: str | None = None
    next_date: date | None = None


class PublicPlanOut(Output):
    name: str
    columns: list[Column]
    rows: list[PublicPlanRow]
    updated_at: datetime
