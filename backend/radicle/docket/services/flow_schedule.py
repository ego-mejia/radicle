"""When a flow that runs on a schedule is due (RAD-197). Pure, no database."""

from datetime import UTC, datetime, time, timedelta
from zoneinfo import ZoneInfo

DAYS = ("mon", "tue", "wed", "thu", "fri", "sat", "sun")
EVERY = ("day", "weekday", *DAYS)


def _runs_on(every: str, weekday: int) -> bool:
    return every == "day" or (every == "weekday" and weekday < 5) or every == DAYS[weekday]


def next_after(now: datetime, *, every: str, at: str, timezone: str) -> datetime:
    """The first `at` ("09:00") of an `every` day after `now`, on that place's clock: when the
    clocks change there, it is still nine in the morning."""
    zone = ZoneInfo(timezone)
    clock, today = time.fromisoformat(at), now.astimezone(zone).date()
    for ahead in range(9):
        day = today + timedelta(days=ahead)
        moment = datetime.combine(day, clock, zone).astimezone(UTC)
        if _runs_on(every, day.weekday()) and moment > now:
            return moment
    raise ValueError(every)  # pragma: no cover - every day of EVERY comes within a week
