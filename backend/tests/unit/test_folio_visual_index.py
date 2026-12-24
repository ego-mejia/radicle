"""What a page's visuals say, and their description, tags and project in Markdown (RAD-204)."""

import pytest

from radicle.folio.services import chunking, convert, schema, visual_index
from radicle.folio.services.parse_markdown import from_markdown

PAGE = """Intro.

# Infra

```mermaid{caption="Servicios" description="API, worker y Postgres" tags="docker, red" project=PA}
flowchart LR
  api[API] -->|cola| worker(Worker)
  api --> db[("Postgres")]
```

# Cifras

| Mes | Cerrados |
| --- | --- |
| Ene | 1,200 |

```chart{kind=bar source=table description="Cerrados por mes"}
```

![Pantalla de inicio](https://x.io/a.png "Inicio"){size=large kind=diagram tags=ui}

![](https://x.io/adorno.png)

:::columns{layout=two}
::::column
```visual{format=html title="Mapa" description="Clic en un estado" tags=mapa}
<style>.a{color:red}</style><button onclick="go()">Jalisco &amp; Colima</button>
```
::::
::::column
Texto.
::::
:::
"""


def test_each_visual_says_what_it_is() -> None:
    found = visual_index.collect(from_markdown(PAGE))
    assert [(v.kind, v.title, v.description) for v in found] == [
        ("diagram", "Servicios", "API, worker y Postgres"),
        ("chart", "", "Cerrados por mes"),
        ("diagram", "Inicio", "Pantalla de inicio"),  # an image of a diagram
        ("interactive", "Mapa", "Clic en un estado"),
    ]
    flow, chart, _, state = found
    assert (flow.tags, flow.project) == (["docker", "red"], "PA")
    assert (flow.heading_path, flow.anchor) == (["Infra"], "infra")
    assert flow.drawn == "API cola Worker Postgres"
    # The chart of the table above it takes that table's numbers with it.
    assert chart.block["attrs"]["data"] == [["Mes", "Cerrados"], ["Ene", 1200.0]]
    assert "source" not in chart.block["attrs"] and chart.drawn == "Mes Cerrados Ene"
    assert state.drawn == "Jalisco & Colima"  # neither its code nor its styles
    assert state.text.startswith("interactive interactivo\nmapa\n")


def test_the_key_changes_only_with_the_visual() -> None:
    before = visual_index.collect(from_markdown(PAGE))
    moved = visual_index.collect(from_markdown("# Antes\n\nMás.\n\n" + PAGE))
    assert [v.key for v in moved] == [v.key for v in before]
    other = visual_index.collect(from_markdown(PAGE.replace("Worker", "Cola")))
    assert [a.key == b.key for a, b in zip(before, other, strict=True)] == [False, True, True, True]
    twice = visual_index.collect(from_markdown(PAGE + "\n" + PAGE))
    assert len(twice) == len(before)


def test_they_travel_in_markdown() -> None:
    doc = from_markdown(PAGE)
    md = convert.to_markdown(doc)
    assert from_markdown(md) == doc
    assert 'description="API, worker y Postgres" tags="docker, red" project=PA' in md
    text = convert.to_text(doc)
    assert "docker red" in text and "Cerrados por mes" in text and "mapa" in text
    # And the page's own sections still read them.
    assert "docker" in chunking.chunk(doc)[1].text


def test_a_tag_that_is_not_one_is_left_out_of_markdown_and_refused_as_json() -> None:
    md = '```mermaid{tags="Docker, con espacios, #red" project=pa}\nflowchart LR; A-->B\n```'
    attrs = from_markdown(md)["content"][0]["attrs"]
    assert (attrs["tags"], attrs["project"]) == (["docker", "red"], "PA")
    block = {"type": "diagram", "attrs": {"language": "mermaid", "source": "x", "tags": ["No va"]}}
    with pytest.raises(schema.SchemaError, match="tags"):
        schema.validate({"type": "doc", "content": [block]})
