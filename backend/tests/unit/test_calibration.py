"""RAD-190: the arithmetic of estimated against real, with numbers worked out by hand."""

from datetime import UTC, datetime
from decimal import Decimal

import pytest

from radicle.docket.services import calibration as cal


def case(hours: float, minutes: float, area: str = "Docs", **more: object) -> cal.Case:
    fields: dict = {
        "key": f"PA-{hours}-{minutes}",
        "title": "Ticket",
        "area": area,
        "milestone": None,
        "type": "task",
        "tags": (),
        "logged": False,
        "resolved_at": datetime(2026, 12, 1, tzinfo=UTC),
        **more,
    }
    return cal.Case(hours=hours, minutes=minutes, **fields)


# Four times the estimate takes twice the time: minutes = 2^1 * estimate^0.5.
CURVE = [(1, 15.49), (2, 21.91), (4, 30.98), (8, 43.82), (16, 61.97)]


def test_the_starting_point_gives_the_minutes_of_the_skill() -> None:
    assert [cal.STARTING.minutes(h) for h in (1, 2, 8, 28)] == [
        (9, 19),
        (12, 27),
        (25, 56),
        (49, 108),
    ]
    assert cal.STARTING.minutes(0.01) == (1, 2), "never zero minutes"
    huge = cal.Calibration("project", 9, 0, 1.5, 1).minutes(9999)
    assert huge == (100_000, 100_000), "never more than a ticket can hold"


def test_a_curve_needs_enough_tickets_that_agree() -> None:
    cases = [case(h, m) for h, m in CURVE * 2]
    found = cal.fit(cases, "project")
    assert found is not None and (found.source, found.cases) == ("project", 10)
    assert (round(found.a, 2), round(found.b, 2), round(found.spread, 2)) == (1.0, 0.5, 0.0)
    assert found.minutes(4) == (31, 44), "the P90 stays apart even when every ticket agrees"

    assert cal.fit(cases[:7], "project") is None, "too few"
    wild = [case(h, m * (100 if i % 2 else 1)) for i, (h, m) in enumerate(CURVE * 2)]
    assert cal.fit(wild, "project") is None, "too scattered"
    assert cal.fit([case(h, 100 / h) for h, _ in CURVE * 2], "project") is None, "bigger is shorter"
    assert cal.fit([case(2, 20)] * 9, "project") is None, "one size says nothing about others"


def test_groups_compare_with_what_is_normal_in_the_project() -> None:
    used = cal.Calibration("project", 10, 1, 0.5, 1)
    docs = [case(h, m * 2) for h, m in CURVE]
    api = [case(h, m / 2, "API", type="bug", tags=("quick-fix",)) for h, m in CURVE]
    both = cal.groups(docs + api, used, "area")
    assert [(g.name, g.cases, round(g.factor, 2), g.sure) for g in both] == [
        ("Docs", 5, 2.0, True),
        ("API", 5, 0.5, True),
    ]
    assert round(both[0].expected, 1) == 31.0 and round(both[0].real, 1) == 62.0
    assert [g.name for g in cal.groups(docs + api, used, "tag")] == ["quick-fix"]
    assert cal.groups([], used, "area") == []
    # Everything twice as slow is what is normal: nothing stands out.
    assert [round(g.factor, 2) for g in cal.groups(docs, used, "area")] == [1.0]


def test_the_narrowest_group_with_enough_tickets_is_the_one_alike() -> None:
    used = cal.Calibration("project", 10, 1, 0.5, 1)
    cases = [case(h, m, tags=("canvas",)) for h, m in CURVE]
    cases += [case(h, m) for h, m in CURVE] + [case(2, 20, "Tiny")]
    found = cal.similar(cases, used, area="Docs", type="task", tags=["canvas"])
    assert found is not None and (found.by, found.name) == ("tag", "canvas")
    found = cal.similar(cases, used, area="Docs", type="task")
    assert found is not None and (found.by, found.cases) == ("area", 10)
    found = cal.similar(cases, used, area="Tiny", type="task")
    assert found is not None and found.by == "type", "one ticket is not a group"
    assert cal.similar(cases, used, area=None, type="bug") is None


@pytest.mark.parametrize(
    ("hours", "factor", "sure", "expected"),
    [
        (28, 1.4, True, "39"),
        (2, 1.4, True, "3"),
        (3, 0.6, True, "2.0"),
        (2, 0.7, True, None),
        (8, 5.0, True, "16"),
        (8, 1.1, True, None),
        (8, 1.4, False, None),
        (0.5, 0.7, True, None),
    ],
)
def test_the_estimate_to_propose(
    hours: float, factor: float, sure: bool, expected: str | None
) -> None:
    group = cal.Group("area", "Docs", 12, 10, 10 * factor, sure)
    found = cal.suggested_hours(hours, group)
    assert found == (Decimal(expected) if expected else None)
    assert cal.suggested_hours(hours, None) is None


def test_five_scattered_tickets_are_not_sure() -> None:
    used = cal.Calibration("project", 10, 1, 0.5, 1)
    scattered = [case(h, m * k) for (h, m), k in zip(CURVE, (8, 0.2, 5, 0.5, 3), strict=True)]
    rest = [case(h, m, "API") for h, m in CURVE]
    docs = next(g for g in cal.groups(scattered + rest, used, "area") if g.name == "Docs")
    assert docs.factor > 1.2 and not docs.sure
