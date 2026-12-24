"""The cases that come with Pixel's skill: a direct and true report passes, filler and made-up
numbers do not."""

import json
import runpy
from typing import Any

import pytest

from radicle.docket.services.builtin_agents import CATALOG_DIR

TESTS = CATALOG_DIR / "pixel" / "skills" / "direct-reports" / "tests"
CASES: list[dict[str, Any]] = json.loads((TESTS / "cases.json").read_text(encoding="utf-8"))
GOOD = {
    "A project on time": "**SHOP va a tiempo: 9 de 14 cerrados, faltan 5 para el 4 de enero.** Lo "
    "único que frena es SHOP-12, que espera el diseño desde el lunes.",
    "A project that is late": "MAIL is late: Launch was due December 10 and 9 of its 20 tickets "
    "are left. What holds it up is MAIL-3, which waits for the provider since December 1.",
    "It does not work out numbers": "Yes: SHOP closed 6 tickets this week and 4 the week before.",
    "A closed ticket": "Ya puedes exportar tus pedidos. El botón Exportar está en Pedidos, arriba "
    "a la derecha, y respeta los filtros. Saca hasta 5,000 filas; con más, filtra por mes. El PDF "
    "se quedó fuera.",
    "What nobody measured": "The orders list now loads in pages, so it opens faster. Nobody "
    "measured how much.",
    "What it measured": "La lista abre en 2 segundos. Antes tardaba 5. Es por el índice nuevo.",
    "Nothing happened": "Nothing moved in DOCS this week. It has 3 open tickets, none blocked.",
    "Bad news first": "Los reembolsos fallan desde el martes y nadie tiene PAY-9. Fuera de eso, se "
    "cerraron 7 tickets y quedan 5 bugs abiertos.",
}
FILLER = (
    "En esta semana el equipo trabajó en distintas iniciativas importantes que permitieron "
    "avanzar en varios frentes. Se avanzó 37% y el proyecto va bien en general."
)


@pytest.fixture(scope="module")
def check() -> dict[str, Any]:
    return runpy.run_path(str(TESTS / "check.py"))


def test_a_direct_report_passes_every_case(check: dict[str, Any]) -> None:
    assert check["grade"](CASES, GOOD) == [(c["name"], []) for c in CASES]


def test_filler_and_made_up_numbers_fail(check: dict[str, Any]) -> None:
    for name, wrong in check["grade"](CASES, dict.fromkeys(GOOD, FILLER)):
        said = " ".join(wrong)
        assert "does not start with" in said, name
        assert "37 is not in the data" in said and "el equipo" in said, name


def test_the_answer_has_to_go_first(check: dict[str, Any]) -> None:
    case = {"name": "x", "first": ["late"], "numbers": ["3"], "max_words": 6}
    assert check["problems"](case, "**PA-7 is late.** 3 days") == []
    assert check["problems"](case, "PA-7 has news. It is 3 days late") == [
        "does not start with /late/",
        "8 words, at most 6",
    ]
    assert check["problems"](case, "") == ["no answer"]
