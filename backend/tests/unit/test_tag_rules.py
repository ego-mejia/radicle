"""Tag rules: which ones Radicle checks, and how a checked rule decides a suggestion."""

import pytest

from radicle.docket.services.tag_rules import Draft, check, checkable, compile_rule, evaluate

BUG = Draft(
    title="El botón de día no se queda en Docs",
    description="Pasa al ir a Tickets después de una migración.",
    type="bug",
    priority="high",
    area="Docs",
    estimate_hours=2,
    tags=("modo-noche",),
)


@pytest.mark.parametrize(
    "rule",
    [
        "estimate_hours <= 4",
        "4 < estimate_hours <= 12",
        "estimate > 12",
        "type = bug",
        "type IN (bug, task)",
        "priority >= high",
        'area = "Mac app"',
        "title ~ error",
        "text ~ docker OR text ~ postgres",
        "#backend",
        "NOT title ~ maqueta",
        "estimate IS EMPTY",
    ],
)
def test_rql_conditions_are_checked(rule: str) -> None:
    assert checkable(rule)


@pytest.mark.parametrize(
    "rule",
    [
        "bug o ajuste de una sola pantalla o función",
        "estimado de 2 h o menos",
        "sin tablas nuevas",
        "o tabla nueva, servicio nuevo o ADR",
        "runner, gateway, motor de flows, memoria, observabilidad, migraciones",
        "status = Done",  # not something a new ticket has
        "estimate <= mucho",
        "priority = urgent",
        "type = epic",
        "title = exacto",
        "area > Docs",
        "tag IS EMPTY",
        "type = bug ORDER BY due",
        "",
    ],
)
def test_text_rules_are_only_shown(rule: str) -> None:
    assert not checkable(rule)


@pytest.mark.parametrize(
    ("rule", "draft", "expected"),
    [
        ("estimate_hours <= 4", BUG, True),
        ("4 < estimate_hours <= 12", BUG, False),
        ("4 < estimate_hours <= 12", Draft(estimate_hours=12), True),
        ("4 < estimate_hours <= 12", Draft(estimate_hours=4), False),
        ("estimate > 12", Draft(), None),
        ("estimate IS EMPTY", Draft(), True),
        ("estimate IS NOT EMPTY", BUG, True),
        ("type = BUG", BUG, True),
        ("type != bug", BUG, False),
        ("type IN (task, draft)", BUG, False),
        ("type NOT IN (task, draft)", BUG, True),
        ("type = bug", Draft(), None),
        ("priority >= high", BUG, True),
        ("priority < medium", BUG, False),
        ("area = docs", BUG, True),
        ("area IS EMPTY", Draft(area=""), True),
        ("title ~ BOTON", BUG, True),  # accents and case do not matter
        ("title ~ migracion", BUG, False),
        ("text ~ migracion", BUG, True),
        ("title !~ maqueta", BUG, True),
        ("#modo-noche", BUG, True),
        ("tag != modo-noche", BUG, False),
        ("type = bug AND estimate <= 2", BUG, True),
        ("type = bug AND estimate <= 2", Draft(type="bug"), None),
        ("type = task AND estimate <= 2", Draft(type="bug"), False),
        ("type = bug OR estimate > 100", Draft(type="bug"), True),
        ("type = task OR estimate > 100", Draft(type="bug"), None),
        ("NOT estimate > 100", Draft(), None),
    ],
)
def test_evaluate(rule: str, draft: Draft, expected: bool | None) -> None:
    node = compile_rule(rule)
    assert node is not None
    assert evaluate(node, draft) is expected


def test_a_tag_is_suggested_when_every_checked_rule_holds() -> None:
    catalog = [
        ("quick-fix", ["bug o ajuste de una pantalla", "type = bug", "estimate_hours <= 2"]),
        ("simple", ["estimate_hours <= 4", "sin tablas nuevas"]),
        ("mediano", ["4 < estimate_hours <= 12"]),
        ("maqueta", ["pantalla nueva o cambio visible"]),
        ("docs", ["area = Docs", "title ~ manual"]),
    ]
    checks = {c.tag: c for c in check(catalog, BUG)}
    assert [t for t, c in checks.items() if c.suggested] == ["quick-fix", "simple"]
    assert [(r.checked, r.holds) for r in checks["quick-fix"].rules] == [
        (False, None),
        (True, True),
        (True, True),
    ]
    # Only text rules: shown, never suggested. A rule that fails stops the tag.
    assert not checks["maqueta"].suggested and not checks["mediano"].suggested
    assert [r.holds for r in checks["docs"].rules] == [True, False]
    # A rule that needs the estimate waits until the ticket has one.
    unknown = check(catalog, Draft(type="bug"))[0]
    assert not unknown.suggested and unknown.rules[2].holds is None
