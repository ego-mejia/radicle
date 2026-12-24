"""The cases that come with Pluma's skill: they can be passed, and the bad text fails them."""

import json
import re
import runpy
from pathlib import Path
from typing import Any

import pytest

from radicle.docket.services.builtin_agents import CATALOG_DIR

TESTS = CATALOG_DIR / "pluma" / "skills" / "clear-writing" / "tests"
CASES: list[dict[str, Any]] = json.loads((TESTS / "cases.json").read_text(encoding="utf-8"))
GOOD = {
    "Who does what": "El menú de la barra ya enseña tus proyectos.",
    "What changes goes first": "Recupera el respaldo de anoche en 5 minutos.",
    "Nothing that says nothing": "The import finished. It skipped 3 rows with no email.",
    "Do not sell": "Search now finds words inside attached files.",
    "A title says what it is": "La página de pagos tarda 9 segundos en abrir",
    "Words of who reads": "Si el correo no sale, tu pedido se guarda igual.",
    "Stop when it is said": "La exportación falló: el disco está lleno. Necesita 2 GB libres.",
    "Two facts are a sentence": "Reports open in 1 second. They used to take 4.",
    "Exact": "Desde el 12 de noviembre el tablero abre en 1 segundo. Antes tardaba 4.",
    "What it is, not what it isn't": "Drag a ticket to another day and its date changes.",
}


@pytest.fixture(scope="module")
def check() -> dict[str, Any]:
    return runpy.run_path(str(TESTS / "check.py"))


def test_a_clear_answer_passes_every_case(check: dict[str, Any]) -> None:
    assert check["grade"](CASES, GOOD) == [(c["name"], []) for c in CASES]


def test_the_text_to_rewrite_fails_its_own_case(check: dict[str, Any]) -> None:
    quoted = {c["name"]: m[1] for c in CASES if (m := re.search(r"'(.+)'", c["task"]))}
    assert len(quoted) >= 6
    for name, wrong in check["grade"](CASES, quoted):
        assert wrong, name


def test_it_says_what_is_wrong(check: dict[str, Any], tmp_path: Path) -> None:
    case = {"name": "x", "must": ["menú"], "never": ["usuario"], "max_words": 3}
    assert check["problems"](case, "El Usuario abre todo rápido") == [
        "lacks /menú/",
        "has /usuario/",
        "5 words, at most 3",
    ]
    assert check["problems"](case, " ") == ["no answer"]
