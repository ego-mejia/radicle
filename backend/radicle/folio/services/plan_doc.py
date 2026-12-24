"""The page of a milestone's plan (RAD-212, ADR 0083): how a new one starts, and its waves,
which are always the live block so the plan never says something its tickets don't."""

from typing import Any, Literal

from radicle.folio.services.build_spec import fold, plain
from radicle.folio.services.parse_markdown import from_markdown

Lang = Literal["en", "es"]
Doc = dict[str, Any]
DOC_TYPE = "plan"

TEXT: dict[Lang, dict[str, str]] = {
    "en": {
        "title": "Plan of {name}",
        "about": "What {name} of {project} brings, what was decided and how it is verified.",
        "waves": "Waves",
        "start": """## What for

_What does it solve, and for whom?_

## What it brings

- 

## Waves

## Decisions

1. 

## How it is verified

- 

## Risks

- 
""",
    },
    "es": {
        "title": "Plan de {name}",
        "about": "Qué trae {name} de {project}, qué se decidió y cómo se verifica.",
        "waves": "Olas",
        "start": """## Para qué

_¿Qué resuelve y para quién?_

## Qué trae

- 

## Olas

## Decisiones

1. 

## Cómo se verifica

- 

## Riesgos

- 
""",
    },
}


def _is_waves(block: Doc, project: str, milestone: str) -> bool:
    attrs = block.get("attrs") or {}
    return (
        block.get("type") == "milestoneWaves"
        and attrs.get("project") == project
        and str(attrs.get("milestone")).lower() == milestone.lower()
    )


def with_waves(doc: Doc, project: str, milestone: str, language: Lang) -> Doc:
    """The page with the milestone's waves: where it has them, under its own heading, or at
    the end."""
    blocks = list(doc.get("content") or [])
    if any(_is_waves(b, project, milestone) for b in blocks):
        return doc
    live = {"type": "milestoneWaves", "attrs": {"project": project, "milestone": milestone}}
    names = {fold(t["waves"]) for t in TEXT.values()}
    under = next(
        (
            i
            for i, b in enumerate(blocks, 1)
            if b.get("type") == "heading" and fold(plain(b)) in names
        ),
        None,
    )
    if under is None:
        title = {"type": "text", "text": TEXT[language]["waves"]}
        blocks.append({"type": "heading", "attrs": {"level": 2}, "content": [title]})
        under = len(blocks)
    return doc | {"content": [*blocks[:under], live, *blocks[under:]]}


def write(content_md: str | None, project: str, milestone: str, language: Lang) -> Doc:
    """What someone wrote, or the headings of a new plan."""
    text = TEXT[language]["start"] if content_md is None else content_md
    return with_waves(from_markdown(text), project, milestone, language)
