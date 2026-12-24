"""RAD-191: a rule read from its page, however someone wrote it, and written back."""

from typing import Any

from radicle.folio.services import parse_markdown, rule_doc, schema
from radicle.folio.services.rule_doc import Case, Rule, build, parse

PAGE = """Lo vimos dos veces en un mes.

## La regla

Al tocar el tema, prueba día y noche.

Navega de Docs a Tickets y vuelta.

## Por qué:

Cada sección guardaba su copia.

## Cómo revisarla

- Una prueba de punta a punta
- Reabrir la app

## Cuándo pasó

- PA-4: el botón no estaba en Docs
- :ticket[PA-7] volvía a día al recargar
- PA-9 y PA-12
- Dos veces más en otro proyecto

## Notas

Falta el teléfono."""


def doc(md: str) -> dict[str, Any]:
    return schema.validate(parse_markdown.from_markdown(md))


def test_a_page_someone_wrote_by_hand() -> None:
    r = parse(doc(PAGE))
    assert r.rule == "Al tocar el tema, prueba día y noche.\nNavega de Docs a Tickets y vuelta."
    assert r.why == "Cada sección guardaba su copia."
    assert r.check == "Una prueba de punta a punta\nReabrir la app"
    assert r.cases == [
        Case("PA-4", "el botón no estaba en Docs"),
        Case("PA-7", "volvía a día al recargar"),
        Case("PA-9"),
        Case("PA-12"),
    ]
    assert len(r.intro) == 1 and len(r.rest) == 2, "the first line, and Notas with its text"
    assert rule_doc.missing(doc(PAGE)) == {}


def test_code_is_kept_as_code() -> None:
    page = schema.validate(build(Rule(check="Every button uses `useTheme`, never its own copy.")))
    said = page["content"][1]["content"]
    assert [n.get("marks") for n in said] == [None, [{"type": "code"}], None]
    assert parse(page).check == "Every button uses `useTheme`, never its own copy."


def test_changing_one_section_keeps_the_rest() -> None:
    before = parse(doc(PAGE))
    after = build(Rule(why="Dos copias del mismo dato."), language="es", before=before)
    again = parse(schema.validate(after))
    assert again.why == "Dos copias del mismo dato."
    assert (again.rule, again.check, again.cases) == (before.rule, before.check, before.cases)
    assert (again.intro, again.rest) == (before.intro, before.rest)


def test_what_it_needs_to_be_published() -> None:
    assert list(rule_doc.missing(doc("Nothing yet"))) == ["rule", "why", "check"]
    made = build(Rule(rule="Test both.", cases=[Case("PA-1", "broke")]))
    assert parse(made).cases == [Case("PA-1", "broke")]
    assert list(rule_doc.missing(schema.validate(made))) == ["why", "check"]
    rule_doc.require_publishable({"doc_type": "guide"}, doc("Any other page"))


def test_the_tickets_of_a_line() -> None:
    lines = ["In PA-1 the menu, and PA-2 too", "PA-1: again", "PA-3, PA-4 and PA-5", "none"]
    assert rule_doc.cases(lines) == [
        Case("PA-1", "In PA-1 the menu, and PA-2 too"),
        Case("PA-3"),
        Case("PA-4"),
        Case("PA-5"),
    ]
