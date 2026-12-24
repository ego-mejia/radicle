"""RAD-195: what tells a page apart as empty, or as another one said twice."""

import uuid

import pytest

from radicle.folio.services.cleanup_scan import alike, is_blank, title_key
from radicle.folio.services.parse_markdown import from_markdown


@pytest.mark.parametrize(
    ("md", "blank"),
    [("", True), ("# \n\n- \n", True), ("Hola", False), ("| a |\n|---|\n|  |", False)],
)
def test_blank(md: str, blank: bool) -> None:
    assert is_blank(from_markdown(md)) is blank


@pytest.mark.parametrize(
    ("one", "other", "same"),
    [
        ("Onboarding", "Onboarding v2 (copia)", True),
        ("Guía de Docker", "guia docker (2)", True),
        ("Reporte semanal 12", "Reporte semanal 13", False),
    ],
)
def test_titles(one: str, other: str, same: bool) -> None:
    assert (title_key(one) == title_key(other)) is same


def test_alike() -> None:
    a, b, c, d = (uuid.uuid4() for _ in range(4))
    base = " ".join(f"palabra{n}" for n in range(60))
    found = alike(
        [
            (a, "Docker", base),
            (b, "Directivas", f"Antes. {base} Y algo más al final."),
            (c, "Otra cosa", " ".join(f"distinta{n}" for n in range(60))),
            (d, "Docker v2", "Corta."),
        ]
    )
    assert [(x.id, x.same_title) for x in found[a]] == [(b, False), (d, True)]
    assert found[a][0].score > 0.9 and c not in found
