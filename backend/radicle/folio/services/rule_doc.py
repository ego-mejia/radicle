"""The parts of a rule in its page (RAD-191, ADR 0070). A rule is a normal Docs page about
something that kept breaking: this reads the rule, why it exists, how to check it and the
tickets where it happened from the sections, in Spanish or English, and writes them back
without touching the rest."""

import re
from dataclasses import dataclass, field
from typing import Any

from radicle.folio.services.build_spec import fold
from radicle.folio.services.ticket_links import KEY_IN_TEXT
from radicle.platform.errors import ValidationFailed

Node = dict[str, Any]
DOC_TYPE = "rule"

# Section -> its heading in each language, and the other names it answers to.
HEADINGS: dict[str, dict[str, str]] = {
    "rule": {"es": "La regla", "en": "The rule"},
    "why": {"es": "Por qué", "en": "Why"},
    "check": {"es": "Cómo revisarla", "en": "How to check it"},
    "cases": {"es": "Cuándo pasó", "en": "When it happened"},
}
ALSO = {
    "regla": "rule",
    "rule": "rule",
    "como revisarlo": "check",
    "como se revisa": "check",
    "how to check": "check",
    "tickets": "cases",
}
NAMES = {fold(name): key for key, both in HEADINGS.items() for name in both.values()} | ALSO
MISSING = {
    "rule": "Say the rule, in a sentence, under 'The rule'.",
    "why": "Say why it exists, under 'Why'.",
    "check": "Say how to check it, under 'How to check it'.",
}
# What is left of a line of tickets without its keys: "PA-1, PA-2 and PA-3" says nothing else.
PUNCTUATION = r"\s,;.&:()/\u2013\u2014-"  # with the long dashes
JOINERS = re.compile(rf"^(?:[{PUNCTUATION}]|\b(?:y|e|and)\b)*$", re.IGNORECASE)
BEFORE = re.compile(r"^[\s,;:\u2013\u2014-]+")


@dataclass(frozen=True)
class Case:
    """A ticket where it happened, and what broke there."""

    key: str
    what: str = ""


@dataclass
class Rule:
    rule: str = ""
    why: str = ""
    check: str = ""
    cases: list[Case] = field(default_factory=list)
    # The page's own blocks: what goes before any heading, each section, and the rest.
    intro: list[Node] = field(default_factory=list)
    blocks: dict[str, list[Node]] = field(default_factory=dict)
    rest: list[Node] = field(default_factory=list)


def _lines(node: Node) -> list[str]:
    """A block as lines of text, with the key of each ticket it links."""
    kind = node.get("type")
    if kind == "text":
        text = str(node.get("text", ""))
        code = any(m.get("type") == "code" for m in node.get("marks", []))
        return [f"`{text}`" if code else text]
    if kind == "ticket":
        return [str(node.get("attrs", {}).get("key", ""))]
    if kind == "hardBreak":
        return ["\n"]
    parts = [_lines(child) for child in node.get("content", [])]
    if kind in ("paragraph", "heading"):
        text = "".join(line for part in parts for line in part)
        return [line.strip() for line in text.split("\n") if line.strip()]
    if kind == "tableRow":
        return [" ".join(line for part in parts for line in part)]
    return [line for part in parts for line in part]


def cases(lines: list[str]) -> list[Case]:
    """Each ticket once: the first line that names it says what broke there."""
    out: dict[str, Case] = {}
    for line in lines:
        keys = KEY_IN_TEXT.findall(line)
        left = KEY_IN_TEXT.sub("", line)
        if not JOINERS.match(left):
            what = line.split(keys[0], 1)[1] if keys and line.startswith(keys[0]) else line
            keys = keys[:1]
        else:
            what = ""
        for key in keys:
            out.setdefault(key, Case(key, BEFORE.sub("", what).rstrip()))
    return list(out.values())


def parse(doc: Node) -> Rule:
    """The rule a page describes. What no section takes goes to `rest`, under its heading,
    so nothing written in the page gets lost."""
    r = Rule()
    section: str | None = None
    rest = r.intro
    for node in doc.get("content", []):
        if node.get("type") == "heading":
            rest = r.rest
            section = NAMES.get(fold(" ".join(_lines(node))))
            if section is None:
                rest.append(node)
        elif section is None:
            if node.get("type") != "paragraph" or _lines(node):
                rest.append(node)
        else:
            r.blocks.setdefault(section, []).append(node)
    text = {k: [line for n in blocks for line in _lines(n)] for k, blocks in r.blocks.items()}
    r.rule, r.why, r.check = ("\n".join(text.get(k, [])) for k in ("rule", "why", "check"))
    r.cases = cases(text.get("cases", []))
    return r


def missing(doc: Node) -> dict[str, str]:
    rule = parse(doc)
    return {k: said for k, said in MISSING.items() if not getattr(rule, k)}


def require_publishable(metadata: dict[str, Any], doc: Node) -> None:
    left = missing(doc) if metadata.get("doc_type") == DOC_TYPE else {}
    if left:
        raise ValidationFailed(
            "This rule can't be published yet. " + " ".join(left.values()),
            code="rule_incomplete",
            errors=[{"field": f, "message": m} for f, m in left.items()],
        )


def _paragraph(*content: Node) -> Node:
    return {"type": "paragraph", "content": list(content)} if content else {"type": "paragraph"}


def _text(text: str) -> Node:
    return {"type": "text", "text": text}


def _said(text: str) -> list[Node]:
    """A line of a rule, with what goes between backticks as code."""
    parts = enumerate(re.split(r"`([^`]+)`", text))
    return [
        _text(part) | ({"marks": [{"type": "code"}]} if i % 2 else {}) for i, part in parts if part
    ]


def _case(case: Case) -> Node:
    link = {"type": "ticket", "attrs": {"key": case.key}}
    said = [link, *_said(f" {case.what}")] if case.what else [link]
    return {"type": "listItem", "content": [_paragraph(*said)]}


def build(rule: Rule, *, language: str = "en", before: Rule | None = None) -> Node:
    """The page of a rule. Over an earlier page it changes only the sections `rule` brings and
    keeps the others, and the rest of the page, as they were written."""
    language = language if language in ("es", "en") else "en"
    made: dict[str, list[Node]] = {
        key: [_paragraph(*_said(line)) for line in getattr(rule, key).split("\n") if line.strip()]
        for key in MISSING
    }
    made["cases"] = (
        [{"type": "bulletList", "content": [_case(c) for c in rule.cases]}] if rule.cases else []
    )
    content: list[Node] = list(before.intro) if before else []
    for key, names in HEADINGS.items():
        blocks = made[key] or (before.blocks.get(key, []) if before else [])
        if blocks:
            heading = {
                "type": "heading",
                "attrs": {"level": 2},
                "content": [_text(names[language])],
            }
            content += [heading, *blocks]
    content += before.rest if before else []
    return {"type": "doc", "content": content or [_paragraph()]}
