"""When a flow that runs on a schedule is due (RAD-197)."""

from datetime import UTC, datetime

import pytest

from radicle.docket.services.flow_schedule import next_after

MEXICO = "America/Mexico_City"  # UTC-6, all year
# Thursday 24 December 2026, 9:00 in Mexico City.
NOW = datetime(2026, 12, 24, 15, 0, tzinfo=UTC)


@pytest.mark.parametrize(
    ("every", "at", "due"),
    [
        ("day", "09:01", datetime(2026, 12, 24, 15, 1)),
        ("day", "09:00", datetime(2026, 12, 25, 15, 0)),  # not again in the same minute
        ("weekday", "08:00", datetime(2026, 12, 25, 14, 0)),
        ("mon", "09:00", datetime(2026, 12, 28, 15, 0)),
        ("thu", "23:30", datetime(2026, 12, 25, 5, 30)),  # tomorrow in UTC, today there
        ("thu", "08:00", datetime(2026, 12, 31, 14, 0)),
    ],
)
def test_the_next_time(every: str, at: str, due: datetime) -> None:
    assert next_after(NOW, every=every, at=at, timezone=MEXICO) == due.replace(tzinfo=UTC)


def test_weekdays_skip_the_weekend() -> None:
    friday = datetime(2026, 12, 25, 15, 0, tzinfo=UTC)
    due = next_after(friday, every="weekday", at="09:00", timezone=MEXICO)
    assert due == datetime(2026, 12, 28, 15, 0, tzinfo=UTC)


def test_nine_is_nine_after_the_clocks_change() -> None:
    # Madrid goes from UTC+1 to UTC+2 on 28 March 2027.
    saturday = datetime(2027, 3, 27, 12, 0, tzinfo=UTC)
    due = next_after(saturday, every="day", at="09:00", timezone="Europe/Madrid")
    assert due == datetime(2027, 3, 28, 7, 0, tzinfo=UTC)
