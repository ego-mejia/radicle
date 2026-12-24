"""RAD-212: the page of a plan always has its milestone's waves, live and once."""

import pytest

from radicle.folio.services import convert, plan_doc

WAVES = "::waves{project=PA milestone=V1}"


def written(md: str | None, language: plan_doc.Lang = "es") -> str:
    return convert.to_markdown(plan_doc.write(md, "PA", "V1", language))


@pytest.mark.parametrize(("language", "heading"), [("es", "## Olas"), ("en", "## Waves")])
def test_a_new_plan_starts_from_its_headings(language: plan_doc.Lang, heading: str) -> None:
    text = written(None, language)
    assert f"{heading}\n\n{WAVES}\n\n## Deci" in text and text.count("## ") == 6


@pytest.mark.parametrize(
    ("md", "expected"),
    [
        # Under its heading, in either language and however it is written.
        ("## OLAS\n\nDe tres en tres.\n\n## Riesgos", f"## OLAS\n\n{WAVES}\n\nDe tres en tres."),
        ("# Plan\n\n## Waves", f"## Waves\n\n{WAVES}"),
        # Without one, at the end.
        ("Una sola idea.", f"Una sola idea.\n\n## Olas\n\n{WAVES}"),
        # Another milestone's don't count.
        ("::waves{project=PA milestone=V2}", f"## Olas\n\n{WAVES}"),
    ],
)
def test_the_waves_go_where_they_belong(md: str, expected: str) -> None:
    text = written(md)
    assert expected in text and text.count(WAVES) == 1


def test_a_plan_that_has_them_stays_as_it_was() -> None:
    md = f"## Cómo va\n\n{WAVES}\n\n## Olas\n\nVer arriba."
    assert written(md).strip() == md
