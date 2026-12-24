"""Estimated against real, by group (RAD-190, ADR 0069): the report Rayo reads."""

from datetime import datetime
from typing import Any

from sqlalchemy.ext.asyncio import AsyncSession

from radicle.docket.db.models import User
from radicle.docket.services import calibration as cal
from radicle.docket.services.reports.common import Report, fail

ESTIMATE_GROUPS = ("ticket", "area", "type", "tag", "milestone")
OVER_FROM, OVER_SHOWN = 1.5, 5
SAMPLE_HOURS = (1, 2, 4, 8, 16)


async def estimates_report(
    db: AsyncSession,
    user: User,
    *,
    ticket_filter: Any,
    by: str,
    since: datetime | None,
    until: datetime | None,
) -> Report:
    """Per group, what a typical ticket took against what its estimate normally takes in the
    project (1.4 = 1.4 times as long). By ticket, the raw numbers behind it."""
    if by not in ESTIMATE_GROUPS:
        raise fail("by", f"Group estimates by {', '.join(ESTIMATE_GROUPS)}.")
    found = await cal.closed(db, user, ticket_filter, since=since, until=until)
    cases = found.cases
    used = await cal.choose(db, user, cases)
    normal = sum(cal.ratio(c, used) for c in cases) / len(cases) if cases else 0.0
    times = {c.key: 2 ** (cal.ratio(c, used) - normal) for c in cases}
    if by == "ticket":
        columns = ["ticket", "estimated_hours", "expected_minutes", "real_minutes", "times_normal"]
        rows = [
            {
                "ticket": c.key,
                "estimated_hours": c.hours,
                "expected_minutes": round(c.minutes / times[c.key], 1),
                "real_minutes": round(c.minutes, 1),
                "times_normal": round(times[c.key], 2),
            }
            for c in cases
        ]
    else:
        columns = [by, "tickets", "expected_minutes", "real_minutes", "times_normal"]
        rows = [
            {
                by: g.name,
                "tickets": g.cases,
                "expected_minutes": round(g.expected, 1),
                "real_minutes": round(g.real, 1),
                "times_normal": round(g.factor, 2),
            }
            for g in cal.groups(cases, used, by)
        ]
    worst = sorted(cases, key=lambda c: -times[c.key])[:OVER_SHOWN]
    summary = {
        "measured": len(cases),
        "logged": sum(c.logged for c in cases),
        "without_time": found.without_time,
        "without_estimate": found.without_estimate,
        "minutes_per_hour": round(_per_hour(cases), 1) if cases else None,
        "worst": [
            {
                "key": c.key,
                "title": c.title,
                "estimated_hours": c.hours,
                "real_minutes": round(c.minutes, 1),
                "times_normal": round(times[c.key], 2),
            }
            for c in worst
            if times[c.key] >= OVER_FROM
        ],
        "calibration": {
            "source": used.source,
            "tickets": used.cases,
            "sample": [
                dict(zip(("hours", "likely", "most"), (h, *used.minutes(h)), strict=True))
                for h in SAMPLE_HOURS
            ],
        },
    }
    return Report("estimates", "Estimated against real", columns, rows, summary)


def _per_hour(cases: list[cal.Case]) -> float:
    """Real minutes per estimated hour, in the middle ticket."""
    return cal.percentile([c.minutes / c.hours for c in cases], 0.5)
