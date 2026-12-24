"""The numbers a report can use, each with where it comes from (RAD-192, ADR 0079)."""

from datetime import date, timedelta

from fastapi import APIRouter, Query
from pydantic import Field

from radicle.docket.services import periods, report_numbers
from radicle.platform.api.deps import AppSettings, CurrentPrincipal, Db
from radicle.platform.api.schemas import Output

router = APIRouter(tags=["reports"])


class ReportNumberOut(Output):
    id: str = Field(description="Its name as the source of a report's number")
    value: float
    unit: str = Field(description="tickets, times, days, hours, minutes or percent")
    what: str
    query: str | None = Field(description="RQL of the tickets it counts or measures")


class ReportNumbersOut(Output):
    start: date | None = Field(description="First day; null for a ticket")
    end: date | None
    items: list[ReportNumberOut]


def _out(
    found: list[report_numbers.Number], start: date | None = None, end: date | None = None
) -> ReportNumbersOut:
    items = [ReportNumberOut.model_validate(n, from_attributes=True) for n in found]
    return ReportNumbersOut(start=start, end=end, items=items)


@router.get("/projects/{key}/report-numbers", response_model=ReportNumbersOut)
async def project_report_numbers(
    key: str,
    principal: CurrentPrincipal,
    db: Db,
    settings: AppSettings,
    start: date | None = Query(default=None, alias="from", description="7 days if left out"),
    end: date | None = Query(default=None, alias="to", description="Today if left out"),
) -> ReportNumbersOut:
    """What happened in some days and how the project is now. Tickets with a security level
    never count: a report ends in a page more people read."""
    end = end or periods.today(settings.timezone)
    start = start or end - timedelta(days=6)
    return _out(await report_numbers.of_project(db, principal.user, key, start, end), start, end)


@router.get("/tickets/{key}/report-numbers", response_model=ReportNumbersOut)
async def ticket_report_numbers(key: str, principal: CurrentPrincipal, db: Db) -> ReportNumbersOut:
    """What there is to count in a ticket. A ticket with a security level answers 422."""
    return _out(await report_numbers.of_ticket(db, principal.user, key))
