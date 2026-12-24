"""Tag suggestions without a model (ADR 0059; Radicle never calls one, ADR 0052).

A rule written as an RQL condition is checked against the ticket:

    estimate_hours <= 4      4 < estimate_hours <= 12      type = bug
    priority >= high         area = Docs                   title ~ error
    text ~ docker            #backend                      NOT title ~ maqueta

Any other rule is text for people and agents: shown, never guessed. A tag is suggested
when at least one of its rules is checked and every checked rule holds. `~` matches a
piece of text ignoring case and accents; `text` is the title and the description.
"""

import re
import unicodedata
from collections.abc import Iterable, Sequence
from dataclasses import dataclass
from functools import lru_cache

from radicle.platform.query import ast
from radicle.platform.query.errors import RQLError
from radicle.platform.query.parser import parse

PRIORITIES = ("lowest", "low", "medium", "high", "highest")
TYPES = ("task", "bug", "draft")
ALIASES = {"estimate_hours": "estimate"}
ORDERED = ("=", "!=", "<", "<=", ">", ">=")
OPS: dict[str, tuple[str, ...]] = {
    "estimate": ORDERED,
    "priority": ORDERED,
    "type": ("=", "!="),
    "area": ("=", "!="),
    "tag": ("=", "!="),
    "title": ("~", "!~"),
    "text": ("~", "!~"),
}
# `4 < estimate_hours <= 12`, which RQL writes as two clauses joined by AND.
RANGE = re.compile(r"\s*(\d+(?:\.\d+)?)\s*(<=?)\s*([a-z_]+)\s*(<=?)\s*(\d+(?:\.\d+)?)\s*", re.I)
FLIP = {"<": ">", "<=": ">="}


@dataclass(frozen=True)
class Draft:
    """The ticket being written, or one that exists."""

    title: str = ""
    description: str = ""
    type: str | None = None
    priority: str | None = None
    area: str | None = None
    estimate_hours: float | None = None
    tags: tuple[str, ...] = ()


@dataclass(frozen=True)
class RuleCheck:
    text: str
    checked: bool  # an RQL condition Radicle evaluates
    holds: bool | None  # None: not checked, or the ticket lacks that field


@dataclass(frozen=True)
class TagCheck:
    tag: str
    rules: tuple[RuleCheck, ...]

    @property
    def suggested(self) -> bool:
        checked = [r for r in self.rules if r.checked]
        return bool(checked) and all(r.holds is True for r in checked)


def fold(text: str) -> str:
    """Lowercase without accents, so `migracion` finds `migración`."""
    decomposed = unicodedata.normalize("NFKD", text.casefold())
    return "".join(c for c in decomposed if not unicodedata.combining(c))


def _field(name: str) -> str:
    lower = name.lower()
    return ALIASES.get(lower, lower)


def _number(text: str) -> float | None:
    try:
        return float(text)
    except ValueError:
        return None


def _value_ok(field: str, text: str) -> bool:
    if field == "estimate":
        return _number(text) is not None
    if field == "priority":
        return text.lower() in PRIORITIES
    if field == "type":
        return text.lower() in TYPES
    return bool(text.strip())


def _valid(node: ast.Node) -> bool:
    """Every clause names a field a ticket form has, with an operator and value it takes."""
    match node:
        case ast.And(items=items) | ast.Or(items=items):
            return all(_valid(i) for i in items)
        case ast.Not(item=item):
            return _valid(item)
        case ast.IsEmpty(field=name):
            return _field(name) in ("estimate", "area")
        case ast.InList(field=name, values=values):
            field = _field(name)
            return "=" in OPS.get(field, ()) and all(_value_ok(field, v.text) for v in values)
        case ast.Compare(field=name, op=op, value=value):
            field = _field(name)
            return op in OPS.get(field, ()) and _value_ok(field, value.text)
    return False  # pragma: no cover - the parser makes no other node


@lru_cache(maxsize=2048)
def compile_rule(text: str) -> ast.Node | None:
    """The rule as a condition Radicle checks, or None when it is text for people."""
    match = RANGE.fullmatch(text)
    if match:
        low, op1, name, op2, high = match.groups()
        text = f"{name} {FLIP[op1]} {low} AND {name} {op2} {high}"
    try:
        query = parse(text)
    except RQLError:
        return None
    if query.where is None or query.order or not _valid(query.where):
        return None
    return query.where


def checkable(rule: str) -> bool:
    return compile_rule(rule) is not None


def _current(field: str, draft: Draft) -> str | float | tuple[str, ...] | None:
    values: dict[str, str | float | tuple[str, ...] | None] = {
        "estimate": draft.estimate_hours,
        "priority": draft.priority,
        "type": draft.type,
        "area": draft.area,
        "tag": draft.tags,
        "title": draft.title,
        "text": f"{draft.title}\n{draft.description}",
    }
    return values[field]


def _compare(field: str, op: str, raw: str, draft: Draft) -> bool | None:
    current = _current(field, draft)
    if current is None:
        return None
    if isinstance(current, tuple):  # tags
        has = raw.lstrip("#").lower() in current
        return has if op == "=" else not has
    if field in ("title", "text"):
        found = fold(raw) in fold(str(current))
        return found if op == "~" else not found
    if field in ("type", "area"):
        equal = str(current).lower() == raw.lower()
        return equal if op == "=" else not equal
    if field == "priority":
        a, b = float(PRIORITIES.index(str(current))), float(PRIORITIES.index(raw.lower()))
    else:
        a, b = float(current), float(raw)
    results = {"=": a == b, "!=": a != b, "<": a < b, "<=": a <= b, ">": a > b, ">=": a >= b}
    return results[op]


def _any(results: list[bool | None]) -> bool | None:
    return True if True in results else None if None in results else False


def evaluate(node: ast.Node, draft: Draft) -> bool | None:
    """True, False, or None when the ticket lacks a field the rule needs."""
    match node:
        case ast.And(items=items):
            results = [evaluate(i, draft) for i in items]
            return False if False in results else None if None in results else True
        case ast.Or(items=items):
            return _any([evaluate(i, draft) for i in items])
        case ast.Not(item=item):
            result = evaluate(item, draft)
            return None if result is None else not result
        case ast.IsEmpty(field=name, negated=negated):
            return (_current(_field(name), draft) in (None, "")) != negated
        case ast.InList(field=name, values=values, negated=negated):
            hit = _any([_compare(_field(name), "=", v.text, draft) for v in values])
            return None if hit is None else hit != negated
        case ast.Compare(field=name, op=op, value=value):
            return _compare(_field(name), op, value.text, draft)
    return None  # pragma: no cover


def check(entries: Iterable[tuple[str, Sequence[str]]], draft: Draft) -> list[TagCheck]:
    """Each tag with its rules: which ones Radicle checks and whether they hold."""
    out: list[TagCheck] = []
    for tag, rules in entries:
        checks: list[RuleCheck] = []
        for text in rules:
            node = compile_rule(text)
            holds = None if node is None else evaluate(node, draft)
            checks.append(RuleCheck(text, node is not None, holds))
        out.append(TagCheck(tag, tuple(checks)))
    return out
