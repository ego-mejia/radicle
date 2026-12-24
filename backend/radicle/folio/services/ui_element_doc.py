"""The parts of a UI element in its page (RAD-193, ADR 0068). An element is a normal Docs
page: this reads its preview, code, variants, uses and tokens from the sections, in Spanish
or English, and writes them back without touching the rest."""

import re
from collections.abc import Iterable
from dataclasses import dataclass, field
from typing import Any

from radicle.folio.services.build_spec import fold, list_items, plain
from radicle.platform.errors import ValidationFailed

Node = dict[str, Any]
DOC_TYPE = "ui-element"
# The states a preview draws, from its own CSS: [data-state="hover"] .btn { ... }
STATE = re.compile(r"""data-state\s*=\s*["']?([a-z][a-z0-9-]{0,29})""")
MAX_STATES = 12

# Section -> its heading in each language, and the other names it answers to.
HEADINGS: dict[str, dict[str, str]] = {
    "preview": {"es": "Vista previa", "en": "Preview"},
    "code": {"es": "Código", "en": "Code"},
    "variants": {"es": "Variantes", "en": "Variants"},
    "use": {"es": "Cuándo usarlo", "en": "When to use it"},
    "avoid": {"es": "Cuándo no", "en": "When not to"},
    "tokens": {"es": "Tokens", "en": "Tokens"},
}
ALSO = {
    "cuando usar": "use",
    "when to use": "use",
    "cuando no usarlo": "avoid",
    "cuando no usar": "avoid",
    "when not to use it": "avoid",
    "when not to use": "avoid",
}
NAMES = {fold(name): key for key, both in HEADINGS.items() for name in both.values()} | ALSO
# What a new element's page starts with, for a person to write over. It is not a preview yet.
EXAMPLE = "data-example"
HOW = {
    "es": "Aquí va la vista previa. Toca Editar y pega su HTML o SVG.",
    "en": "The preview goes here. Choose Edit and paste its HTML or SVG.",
}
SAMPLE = (
    f'<p {EXAMPLE} style="margin:0;padding:24px;text-align:center;color:var(--rdc-muted);'
    'font-family:var(--rdc-font)">%s</p>'
)
COLUMNS = {"es": ("Token", "Día", "Noche"), "en": ("Token", "Light", "Dark")}


@dataclass(frozen=True)
class Token:
    name: str
    light: str = ""
    dark: str = ""


@dataclass(frozen=True)
class Code:
    code: str
    language: str = ""


@dataclass(frozen=True)
class Preview:
    code: str
    format: str = "html"
    description: str = ""


@dataclass
class Element:
    preview: Preview | None = None
    code: list[Code] = field(default_factory=list)
    variants: list[str] = field(default_factory=list)
    use: list[str] = field(default_factory=list)
    avoid: list[str] = field(default_factory=list)
    tokens: list[Token] = field(default_factory=list)
    # The page's own blocks for each section, and the ones that belong to none.
    blocks: dict[str, list[Node]] = field(default_factory=dict)
    rest: list[Node] = field(default_factory=list)

    @property
    def states(self) -> list[str]:
        """What the preview can show besides its normal state."""
        found = STATE.findall(self.preview.code) if self.preview else []
        return [s for s in dict.fromkeys(found) if s != "normal"][:MAX_STATES]


def _tokens(table: Node) -> list[Token]:
    out: list[Token] = []
    for i, row in enumerate(table.get("content", [])):
        cells = row.get("content", [])
        if i == 0 and any(c.get("type") == "tableHeader" for c in cells):
            continue
        name, light, dark = [*(plain(c).strip() for c in cells), "", "", ""][:3]
        if name:
            out.append(Token(name, light, dark or light))
    return out


def parse(doc: Node) -> Element:
    """The element a page describes. What no section takes goes to `rest`, under its heading,
    so nothing written in the page gets lost."""
    e = Element()
    section: str | None = None
    level = 0
    waiting: Node | None = None  # a section's heading, until something of it is left over

    has_code = any(
        n.get("type") == "heading" and NAMES.get(fold(plain(n))) == "code"
        for n in doc.get("content", [])
    )

    def take(node: Node, kind: str) -> None:
        e.blocks.setdefault(kind, []).append(node)

    for node in doc.get("content", []):
        kind, attrs = node.get("type"), node.get("attrs", {})
        if kind == "heading":
            name, here = NAMES.get(fold(plain(node))), int(attrs.get("level", 1))
            if name is None:
                if waiting and here > level:
                    e.rest.append(waiting)  # a part of that section with its own heading
                e.rest.append(node)
            section, level, waiting = name, here, node if name else None
            continue
        if kind == "visual" and "preview" not in e.blocks:
            code = str(attrs.get("code", ""))
            if EXAMPLE not in code:
                about = str(attrs.get("description") or "")
                e.preview = Preview(code, str(attrs.get("format", "html")), about)
            take(node, "preview")
        elif kind == "codeBlock" and (
            section == "code" or (not has_code and section in (None, "preview"))
        ):
            if plain(node).strip():
                e.code.append(Code(plain(node), str(attrs.get("language") or "")))
            take(node, "code")
        elif section in ("variants", "use", "avoid") and kind in ("bulletList", "orderedList"):
            getattr(e, section).extend(list_items(node))
            take(node, section)
        elif section == "tokens" and kind == "table":
            e.tokens += _tokens(node)
            take(node, "tokens")
        elif kind != "paragraph" or plain(node).strip():
            if waiting:
                e.rest.append(waiting)
                waiting = None
            e.rest.append(node)
    return e


def missing(metadata: dict[str, Any], doc: Node) -> dict[str, str]:
    """What a UI element needs before publishing: how it looks and what to copy."""
    element, out = parse(doc), {}
    if element.preview is None:
        out["preview"] = "Add a Visual block: it is the element's preview."
    if not element.code and metadata.get("ui_category") != "tokens":
        out["code"] = "Add a Code block with what people should copy."
    return out


def require_publishable(metadata: dict[str, Any], doc: Node) -> None:
    left = missing(metadata, doc) if metadata.get("doc_type") == DOC_TYPE else {}
    if left:
        raise ValidationFailed(
            "This UI element can't be published yet. " + " ".join(left.values()),
            code="ui_element_incomplete",
            errors=[{"field": f, "message": m} for f, m in left.items()],
        )


def _paragraph(text: str) -> Node:
    return (
        {"type": "paragraph", "content": [{"type": "text", "text": text}]}
        if text
        else {"type": "paragraph"}
    )


def _list(items: Iterable[str]) -> list[Node]:
    rows = [{"type": "listItem", "content": [_paragraph(i.strip())]} for i in items if i.strip()]
    return [{"type": "bulletList", "content": rows}] if rows else []


def _row(cells: Iterable[str], kind: str = "tableCell") -> Node:
    return {
        "type": "tableRow",
        "content": [{"type": kind, "content": [_paragraph(c)]} for c in cells],
    }


def _blocks(e: Element, title: str, language: str) -> dict[str, list[Node]]:
    """What the element says, as blocks of a page."""
    out = {key: _list(getattr(e, key)) for key in ("variants", "use", "avoid")}
    if e.preview:
        about = {"title": title, "description": e.preview.description or title}
        shown = {"format": e.preview.format, "code": e.preview.code}
        out["preview"] = [{"type": "visual", "attrs": shown | about}]
    out["code"] = [
        {
            "type": "codeBlock",
            "attrs": {"language": c.language or None},
            "content": [{"type": "text", "text": c.code}],
        }
        for c in e.code
        if c.code.strip()
    ]
    if e.tokens:
        head = _row(COLUMNS[language], "tableHeader")
        rows = [_row((t.name, t.light, t.dark)) for t in e.tokens]
        out["tokens"] = [{"type": "table", "content": [head, *rows]}]
    return out


def _scaffold(title: str, language: str) -> dict[str, list[Node]]:
    """Every section of a new element, empty."""
    item = {"type": "bulletList", "content": [{"type": "listItem", "content": [_paragraph("")]}]}
    head = _row(COLUMNS[language], "tableHeader")
    sample = SAMPLE % HOW[language]
    attrs = {"format": "html", "code": sample, "title": title, "description": title}
    return {
        "preview": [{"type": "visual", "attrs": attrs}],
        "code": [{"type": "codeBlock", "attrs": {"language": "tsx"}}],
        "variants": [item],
        "use": [item],
        "avoid": [item],
        "tokens": [{"type": "table", "content": [head, _row(("", "", ""))]}],
    }


def build(e: Element, *, title: str, language: str = "en", before: Element | None = None) -> Node:
    """The page of an element. A new one without anything yet has every section, to fill in.
    Over an earlier page it changes only the sections `e` brings and keeps the others, and the
    rest of the page, as they were written."""
    language = language if language in COLUMNS else "en"
    made = _blocks(e, title, language)
    kept = before.blocks if before else {}
    if before is None and not any(made.values()):
        kept = _scaffold(title, language)
    content: list[Node] = []
    for key, names in HEADINGS.items():
        blocks = made.get(key) or kept.get(key)
        if blocks:
            heading = {"type": "text", "text": names[language]}
            content.append({"type": "heading", "attrs": {"level": 2}, "content": [heading]})
            content += blocks
    content += before.rest if before else []
    return {"type": "doc", "content": content or [_paragraph("")]}
