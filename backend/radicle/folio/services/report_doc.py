"""The page of a report (RAD-192, ADR 0079): the answer, the detail and a table that says
where each number comes from, which Radicle writes itself. It also finds the numbers of a
text, so one without a source does not get there."""

import re
from collections.abc import Collection, Iterable
from dataclasses import dataclass
from datetime import date
from typing import Any
from urllib.parse import quote

import radicle.docket.public as docket
from radicle.folio.services.parse_markdown import from_markdown
from radicle.folio.services.ticket_links import KEY_IN_TEXT

Node = dict[str, Any]
DOC_TYPE = "report"

MONTH = (
    r"(?:ene(?:ro)?|feb(?:rero|ruary)?|mar(?:zo|ch)?|abr(?:il)?|apr(?:il)?|mayo?|jun(?:io|e)?|"
    r"jul(?:io|y)?|ago(?:sto)?|aug(?:ust)?|sep(?:t|tiembre|tember)?|oct(?:ubre|ober)?|"
    r"nov(?:iembre|ember)?|dic(?:iembre)?|dec(?:ember)?|jan(?:uary)?)\b\.?"
)
TO = r"(?:\s*(?:-|\u2013|al?|y|to|and|through)\s*"
# What has digits and counts nothing, in the order it is taken out.
NOT_A_COUNT = [
    re.compile(p, re.IGNORECASE | re.MULTILINE)
    for p in (
        r"^(`{3,}|~{3,})(?!\s*chart).*?^\1\s*$",  # code; a chart carries numbers of its own
        r"`[^`\n]+`",
        r"\]\([^)]*\)",
        r"https?://\S+",
        r"^::+[^\n]*$",  # blocks: Radicle fills them with its own data
        r"^\s*\d+[.)]\s",  # the place in a list
        r"\d{4}-\d{2}-\d{2}(?:T[\d:.Z+-]+)?",
        r"\b\d{1,2}/\d{1,2}(?:/\d{2,4})?\b",
        rf"\b\d{{1,2}}{TO}\d{{1,2}})?\s+(?:de\s+)?{MONTH}(?:\s+(?:del?\s+)?\d{{4}})?",
        rf"\b{MONTH}\s+\d{{1,2}}(?:st|nd|rd|th)?\b{TO}\d{{1,2}})?(?:,?\s*\d{{4}}\b)?",
        r"\b\d{1,2}:\d{2}\b",
        r"\bv?\d+(?:\.\d+){2,}\b",
        r"(?<![\d.,$])\b(?:19|20)\d{2}\b(?![.,]?\d)",  # a year
    )
]
NOT_A_COUNT[0] = re.compile(NOT_A_COUNT[0].pattern, re.IGNORECASE | re.MULTILINE | re.DOTALL)
UNIT = r"(?:ms|s|min|h|d|x|k|[KMG]B|px)\b"  # stuck to the number, as in 10ms
COUNT = re.compile(rf"(?<![\w.,#-])\d+(?:[.,]\d+)*(?=$|{UNIT}|[^\w-]|-(?!\w))")

PERIOD = r"\b(?:los|últimos|the|last|past|previous)\s+{days}\s+(?:días|days)\b"

MONTHS = {
    "es": "enero febrero marzo abril mayo junio julio agosto septiembre octubre noviembre "
    "diciembre",
    "en": "January February March April May June July August September October November December",
}
WORDS: dict[str, dict[str, Any]] = {
    "es": {
        "heading": "De dónde sale cada número",
        "columns": ("Número", "Qué cuenta", "De dónde sale"),
        "tickets": "Ver los tickets",
        "measured": "Lo calcula Radicle",
    },
    "en": {
        "heading": "Where each number comes from",
        "columns": ("Number", "What it counts", "Where it comes from"),
        "tickets": "See the tickets",
        "measured": "Radicle works it out",
    },
}


@dataclass(frozen=True)
class Row:
    """A checked number: the tickets it comes from, or the one that says it."""

    number: str
    what: str
    query: str | None = None
    ticket: str | None = None


def numbers_in(markdown: str, names: Iterable[str] = (), days: int | None = None) -> list[str]:
    """The numbers a text says, once each. Dates, ticket keys, versions, code, `names`
    (a milestone called 'Shop 2.0') and the `days` the report covers ('the last 7 days') are not
    numbers of the report."""
    text = markdown
    if days is not None:
        text = re.sub(PERIOD.format(days=days), " ", text, flags=re.IGNORECASE)
    for pattern in NOT_A_COUNT:
        text = pattern.sub(" ", text)
    text = re.sub(r"(?<=\d)[-\u2013](?=\d)", " ", KEY_IN_TEXT.sub(" ", text))  # 3-4 are two
    for name in sorted((n for n in names if n and re.search(r"\d", n)), key=len, reverse=True):
        text = re.sub(re.escape(name), " ", text, flags=re.IGNORECASE)
    return list(dict.fromkeys(COUNT.findall(text)))


def without_source(numbers: Iterable[str], sources: Iterable[docket.ReportSource]) -> list[str]:
    known = [docket.number_values(s.number) for s in sources]
    return [n for n in numbers if not any(docket.number_values(n) & v for v in known)]


def about_project(project: str, start: date, end: date, language: str) -> str:
    """What goes under the title of a project's report, so who reads it later knows when it was:
    'Cómo va el proyecto PA, del 18 al 24 de diciembre de 2026.'"""
    names = MONTHS.get(language, MONTHS["en"]).split()
    first, last = names[start.month - 1], names[end.month - 1]
    same_month = (start.year, start.month) == (end.year, end.month)
    if language == "es":
        year = "" if start.year == end.year else f" de {start.year}"
        since = f"{start.day}" if same_month else f"{start.day} de {first}{year}"
        when = f"del {since} al {end.day} de {last} de {end.year}"
        return f"Cómo va el proyecto {project}, {when}."
    year = "" if start.year == end.year else f", {start.year}"
    until = f"{end.day}" if same_month else f"{last} {end.day}"
    return f"How the project {project} is going, {first} {start.day}{year} to {until}, {end.year}."


def about_ticket(key: str, title: str, language: str) -> str:
    if language == "es":
        return f"Qué dejó hecho el ticket {key} al cerrarse: {title}."
    return f"What the ticket {key} left done when it closed: {title}."


def _text(text: str, *marks: Node) -> Node:
    return {"type": "text", "text": text} | ({"marks": list(marks)} if marks else {})


def _cell(kind: str, *content: Node) -> Node:
    return {"type": kind, "content": [{"type": "paragraph", "content": list(content)}]}


def _place(row: Row, project: str, words: dict[str, Any]) -> list[Node]:
    if row.ticket:
        return [{"type": "ticket", "attrs": {"key": row.ticket}}]
    if not row.query:
        return [_text(words["measured"])]
    href = f"/p/{project}/list?q={quote(row.query)}"
    return [_text(words["tickets"], {"type": "link", "attrs": {"href": href}})]


def keys_in(text: str) -> list[str]:
    return list(dict.fromkeys(KEY_IN_TEXT.findall(text)))


def _with_tickets(node: Node, tickets: Collection[str], seen: set[str]) -> Node:
    """The keys someone wrote, as the tickets they are; the next times, only a link. In code
    and links they stay as text."""
    inside: list[Node] = []
    for child in node.get("content", []):
        marks = {m["type"] for m in child.get("marks", [])}
        if child["type"] != "text" or marks & {"code", "link"}:
            inside.append(_with_tickets(child, tickets, seen))
            continue
        for i, part in enumerate(KEY_IN_TEXT.split(child["text"])):
            if i % 2 and part in seen:
                link = {"type": "link", "attrs": {"href": f"/t/{part}"}}
                inside.append(_text(part, *child.get("marks", []), link))
            elif i % 2 and part in tickets:
                seen.add(part)
                inside.append({"type": "ticket", "attrs": {"key": part}})
            elif part:
                inside.append(child | {"text": part})
    return node | {"content": inside} if inside else node


def build(
    answer: str,
    detail: str,
    rows: list[Row],
    *,
    project: str,
    language: str,
    tickets: Collection[str] = (),
) -> Node:
    """The answer goes first and the sources last. Without numbers there is no table."""
    words = WORDS.get(language, WORDS["en"])
    seen: set[str] = set()
    content: list[Node] = [
        _with_tickets(node, tickets, seen)
        for text in (answer, detail)
        if text.strip()
        for node in from_markdown(text)["content"]
    ]
    if rows:
        header = [_cell("tableHeader", _text(c)) for c in words["columns"]]
        body = [
            [
                _cell("tableCell", _text(r.number, {"type": "bold"})),
                _cell("tableCell", _text(r.what)),
                _cell("tableCell", *_place(r, project, words)),
            ]
            for r in rows
        ]
        content += [
            {"type": "heading", "attrs": {"level": 2}, "content": [_text(words["heading"])]},
            {
                "type": "table",
                "content": [{"type": "tableRow", "content": cells} for cells in (header, *body)],
            },
        ]
    return {"type": "doc", "content": content}
