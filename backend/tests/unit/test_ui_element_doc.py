"""Reading a UI element from its page and writing it back (RAD-193, ADR 0068)."""

import pytest

from radicle.folio.services import schema, ui_starter, visuals
from radicle.folio.services.parse_markdown import from_markdown
from radicle.folio.services.ui_element_doc import (
    Code,
    Element,
    Preview,
    Token,
    build,
    missing,
    parse,
)

BUTTON = Element(
    preview=Preview('<style>[data-state="hover"] b{color:red}</style><b>Save</b>', "html", "Btn"),
    code=[Code("<Button>Save</Button>", "tsx")],
    variants=["Primary: one per screen"],
    use=["For an action"],
    avoid=["To go to a page"],
    tokens=[Token("accentFill", "#C6F432", "#C6F432"), Token("radius", "8px", "8px")],
)
PAGE = """
Lo usamos desde 2024.

## Código

```tsx
<Boton>Guardar</Boton>
```

## Cuándo usarlo:

- Una acción **principal** por pantalla

Más vale una que tres.

### Ejemplos

- Guardar

## Cuando no usarlo

1. Para navegar

## Tokens

| Token | Día | Noche |
| --- | --- | --- |
| border | #E5E9F0 | #272C34 |
| radius | 8px | |

## Historia

```sh
git log
```
"""


def text(nodes: list[dict]) -> str:
    return " ".join(str(n) for n in nodes)


@pytest.mark.parametrize("language", ["es", "en"])
def test_writes_the_page_and_reads_the_same(language: str) -> None:
    doc = schema.validate(build(BUTTON, title="Button", language=language))
    again = parse(doc)
    for part in ("preview", "code", "variants", "use", "avoid", "tokens"):
        assert getattr(again, part) == getattr(BUTTON, part)
    assert again.states == ["hover"] and again.rest == []


def test_reads_a_page_someone_wrote_and_loses_nothing() -> None:
    e = parse(from_markdown(PAGE))
    assert [c.code for c in e.code] == ["<Boton>Guardar</Boton>"]
    assert e.use == ["Una acción principal por pantalla"] and e.avoid == ["Para navegar"]
    assert e.tokens == [Token("border", "#E5E9F0", "#272C34"), Token("radius", "8px", "8px")]
    rest = text(e.rest)
    assert (
        "desde 2024" in rest and "Más vale una" in rest and "git log" in rest and "Ejemplos" in rest
    )
    # What is left over keeps its heading, and what was taken is not repeated.
    assert "Cuándo usarlo" in rest and "Para navegar" not in rest


def test_changes_only_the_sections_it_gets() -> None:
    before = parse(from_markdown(PAGE))
    doc = build(Element(avoid=["Dos juntos"]), title="Botón", language="es", before=before)
    after = parse(doc)
    assert after.avoid == ["Dos juntos"] and after.use == before.use
    assert after.code == before.code and after.tokens == before.tokens
    assert "desde 2024" in text(after.rest)
    assert "'type': 'bold'" in text(after.blocks["use"])  # as it was written


def test_says_what_is_missing_to_publish() -> None:
    empty = {"type": "doc", "content": [{"type": "paragraph"}]}
    assert set(missing({}, empty)) == {"preview", "code"}
    assert set(missing({"ui_category": "tokens"}, empty)) == {"preview"}
    assert missing({}, build(BUTTON, title="Button")) == {}


@pytest.mark.parametrize("language", ["es", "en"])
def test_the_starter_elements_work_in_the_sandbox(language: str) -> None:
    items = ui_starter.elements(language)
    assert len({i.title for i in items}) == 8
    for i in items:
        assert 40 <= len(i.description) <= 400, i.title
        report = visuals.check("html", i.preview, i.description)
        assert report.valid and not report.warnings, (i.title, report)
        assert i.code and i.use and i.avoid and i.tokens


@pytest.mark.parametrize("language", ["es", "en"])
def test_a_new_element_has_every_section_to_fill_in(language: str) -> None:
    doc = build(Element(), title="Chip", language=language)
    schema.validate(doc)
    e = parse(doc)
    assert len([n for n in doc["content"] if n["type"] == "heading"]) == 6
    assert (e.preview, e.code, e.use, e.tokens, e.rest) == (None, [], [], [], [])
    assert set(missing({}, doc)) == {"preview", "code"}  # the example is not a preview
    # Filling in one section leaves the others as they are.
    again = parse(build(Element(use=["To filter"]), title="Chip", language=language, before=e))
    assert again.use == ["To filter"] and set(again.blocks) == set(e.blocks)
