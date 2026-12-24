"""What a page's visuals say, for searching them (RAD-204, ADR 0076): its SVG or HTML
visuals, diagrams, charts and images, each with its kind, description, tags and the words
drawn inside. They go in the same index as the page's sections, one entry each."""

import hashlib
import html
import json
import re
from collections.abc import Iterator
from dataclasses import dataclass
from typing import Any

from radicle.folio.services import chunking, convert

Node = dict[str, Any]
KINDS = ("diagram", "image", "chart", "interactive")
TYPES = ("visual", "diagram", "chart", "image")
WORDS = 200  # of what is drawn: enough to tell two visuals apart
# People ask for "el diagrama" as often as for "the diagram".
SAYS = {
    "diagram": "diagram diagrama",
    "image": "image picture imagen",
    "chart": "chart gráfica",
    "interactive": "interactive interactivo",
}
_SCRIPTED = re.compile(r"<script\b|\son[a-z]+\s*=|<(?:button|input|select)\b", re.IGNORECASE)
_HIDDEN = re.compile(r"<(script|style)\b.*?</\1\s*>|<!--.*?-->", re.IGNORECASE | re.DOTALL)
_TAG = re.compile(r"<[^>]+>")
# A Mermaid label sits between brackets, bars or quotes, or after a colon.
_LABEL = re.compile(r"""\[+([^\[\]]+)\]+|\(+([^()]+)\)+|\{+([^{}]+)\}+|\|([^|]+)\||:\s*([^:\n]+)""")


@dataclass(frozen=True)
class Visual:
    key: str  # stays the same while the visual doesn't change
    kind: str
    title: str  # its own, or empty
    description: str
    tags: list[str]
    project: str | None
    drawn: str  # the words inside it
    block: Node
    heading_path: list[str]
    anchor: str | None

    @property
    def text(self) -> str:
        """What search reads besides its title and description."""
        return "\n".join(v for v in (SAYS[self.kind], " ".join(self.tags), self.drawn) if v)


def _plain(code: str) -> str:
    return html.unescape(_TAG.sub(" ", _HIDDEN.sub(" ", code)))


def _drawn(kind: str, attrs: dict[str, Any]) -> str:
    if kind == "visual":
        text = _plain(str(attrs.get("code") or ""))
    elif kind == "diagram":
        found = _LABEL.findall(str(attrs.get("source") or ""))
        text = " ".join(next(g for g in groups if g) for groups in found)
    else:
        rows = attrs.get("data") or []
        text = " ".join([str(c) for c in rows[0]] + [str(r[0]) for r in rows[1:]]) if rows else ""
    return " ".join(re.sub(r"[\"'`<>()\[\]{}]|\bbr\b", " ", text).split()[:WORDS])


def kind_of(node: Node) -> str:
    """The kind someone chose, or what the block is."""
    attrs = node.get("attrs") or {}
    if node["type"] in ("visual", "image") and attrs.get("kind") in KINDS:
        return str(attrs["kind"])
    if node["type"] != "visual":
        return str(node["type"])
    return "interactive" if _SCRIPTED.search(str(attrs.get("code") or "")) else "diagram"


def _rows(table: Node) -> list[list[Any]]:
    """A page's table as a chart's data: labels in the first row and column, then numbers."""
    rows: list[list[Any]] = []
    for row in table.get("content") or []:
        cells = [convert.to_text({"type": "doc", "content": [c]}).strip() for c in row["content"]]
        rows.append([cells[0], *(_number(c) for c in cells[1:])] if rows else [*cells])
    return rows


def _number(text: str) -> float:
    found = re.search(r"-?\d+(?:\.\d+)?", text.replace(",", ""))
    return float(found.group()) if found else 0


def _with_data(node: Node, before: Node | None) -> Node:
    """A chart of the table above it, with that table's numbers: on its own it has none."""
    attrs = node.get("attrs") or {}
    if node["type"] != "chart" or attrs.get("source") != "table":
        return node
    data = _rows(before) if before and before.get("type") == "table" else None
    kept = {k: v for k, v in attrs.items() if k != "source"}
    return {"type": "chart", "attrs": kept | {"data": data}}


def _blocks(nodes: list[Node]) -> Iterator[Node]:
    before = None
    for node in nodes:
        if node.get("type") in TYPES:
            yield _with_data(node, before)
        yield from _blocks(node.get("content") or [])
        before = node


def collect(doc: Node) -> list[Visual]:
    """The page's visuals in reading order. An image nobody described is left out: there is
    nothing to compare a question with."""
    out: dict[str, Visual] = {}
    for section in chunking.sections(doc):
        for node in _blocks(section.blocks):
            attrs = node.get("attrs") or {}
            if node["type"] == "image":
                title, description = attrs.get("caption") or "", attrs.get("alt") or ""
                if not (title or description):
                    continue
            else:
                title = attrs.get("title") or attrs.get("caption") or ""
                description = attrs.get("description") or ""
            raw = json.dumps(node, sort_keys=True, ensure_ascii=False)
            key = hashlib.sha256(raw.encode()).hexdigest()[:12]
            out.setdefault(
                key,
                Visual(
                    key=key,
                    kind=kind_of(node),
                    title=title.strip(),
                    description=description.strip(),
                    tags=list(attrs.get("tags") or []),
                    project=attrs.get("project") or None,
                    drawn=_drawn(node["type"], attrs),
                    block=node,
                    heading_path=section.path,
                    anchor=section.anchor,
                ),
            )
    return list(out.values())
