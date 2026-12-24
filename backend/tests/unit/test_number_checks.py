"""How people write a number, and when two are the same (RAD-192, ADR 0079)."""

from decimal import Decimal

from radicle.docket.services.number_checks import same, values_of


def test_how_people_write_a_number() -> None:
    assert values_of("1.200") == {Decimal(1200), Decimal("1.2")}
    assert values_of("2,5") == {Decimal("2.5")} and values_of("37%") == {Decimal(37)}
    assert values_of("1,234.5") == values_of("1.234,5") == {Decimal("1234.5")}
    assert values_of("1.234.567") == {Decimal(1234567)} and values_of("many") == set()


def test_a_number_can_be_rounded_and_nothing_else() -> None:
    assert all(same(said, 5.35) for said in ("5.35", "5.4", "5,4", "5"))
    assert not any(same(said, 5.35) for said in ("5.3", "6", "5.36"))
    assert same("1,200", 1200) and not same("12", 120)
