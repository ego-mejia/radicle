"""A custom view as blocks of the UI kit (RAD-178): what each one asks for, worked out for the
person who opens it, in their language."""

from __future__ import annotations

from collections.abc import Awaitable, Callable
from dataclasses import dataclass, field
from datetime import date, timedelta
from itertools import pairwise
from typing import Any, Literal

from sqlalchemy import ColumnElement, func, select
from sqlalchemy.ext.asyncio import AsyncSession

from radicle.docket.db.models import Project, Ticket, User
from radicle.docket.services import (
    branch_blocks,
    branch_tree,
    milestone_waves,
    planning,
    project_context,
    search,
    wave_blocks,
)
from radicle.docket.services import view_spec as spec
from radicle.docket.services.access import project_access
from radicle.docket.services.view_facts import Fact, Facts, Key, Span, load
from radicle.platform.errors import NotFound, ProblemError, ValidationFailed
from radicle.platform.query.errors import RQLError
from radicle.platform.services import view_blocks

Lang = Literal["en", "es"]
Block = dict[str, Any]
DAYS = {"week": 7, "month": 28}
MAX_SERIES = 6
_MONTHS = {
    "en": "Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec".split(),
    "es": "ene feb mar abr may jun jul ago sep oct nov dic".split(),
}
_WEEK = {
    "en": "Mon Tue Wed Thu Fri Sat Sun".split(),
    "es": "lun mar mié jue vie sáb dom".split(),
}
_METRICS: dict[str, tuple[str, str]] = {
    "closed": ("Closed", "Cerrados"),
    "created": ("Created", "Creados"),
    "open": ("Open", "Abiertos"),
    "late": ("Late", "Atrasados"),
    "on_time": ("On time", "A tiempo"),
    "hours": ("Hours", "Horas"),
}
_BY: dict[str, tuple[str, str, str, str]] = {
    "assignee": ("Who", "Quién", "Unassigned", "Sin asignar"),
    "area": ("Area", "Área", "No area", "Sin área"),
    "project": ("Project", "Proyecto", "", ""),
    "milestone": ("Milestone", "Milestone", "No milestone", "Sin milestone"),
    "type": ("Type", "Tipo", "", ""),
    "priority": ("Priority", "Prioridad", "", ""),
    "tag": ("Tag", "Tag", "No tags", "Sin tags"),
}
_WORDS = {
    "task": "Tarea",
    "bug": "Bug",
    "draft": "Borrador",
    "highest": "Muy alta",
    "high": "Alta",
    "medium": "Media",
    "low": "Baja",
    "lowest": "Muy baja",
}
_PER: dict[str, tuple[str, str]] = {
    "day": ("per day", "por día"),
    "week": ("per week", "por semana"),
    "month": ("per month", "por mes"),
}


@dataclass(frozen=True)
class Opened:
    """Who looks, at what range and since when."""

    user: User
    range: spec.Range
    today: date
    tz: str
    lang: Lang = "en"

    @property
    def span(self) -> Span:
        return Span(self.today - timedelta(days=DAYS[self.range] - 1), self.today)

    @property
    def before(self) -> Span:
        start = self.span.start
        return Span(start - timedelta(days=DAYS[self.range]), start - timedelta(days=1))

    def tr(self, en: str, es: str) -> str:
        return es if self.lang == "es" else en

    def day(self, d: date) -> str:
        month = _MONTHS[self.lang][d.month - 1]
        return f"{d.day} {month}" if self.lang == "es" else f"{month} {d.day}"

    def subtitle(self) -> str:
        """From when to when it is, like 18 to 24 Dec."""
        start, end = self.day(self.span.start), self.day(self.span.end)
        return self.tr(f"{start} to {end}", f"Del {start} al {end}")

    def metric(self, name: str) -> str:
        return self.tr(*_METRICS[name])


def _months_back(day: date, n: int) -> date:
    total = day.year * 12 + day.month - 1 - n
    return date(total // 12, total % 12 + 1, 1)


def buckets(o: Opened, per: spec.Period, last: int) -> list[tuple[str, Span]]:
    """The last days, weeks (of seven days, up to today) or months, the oldest first."""
    if per == "month":
        firsts = [_months_back(o.today, n) for n in range(last - 1, -2, -1)]
        return [
            (_MONTHS[o.lang][a.month - 1], Span(a, b - timedelta(days=1)))
            for a, b in pairwise(firsts)
        ]
    step = 1 if per == "day" else 7
    out = []
    for n in range(last - 1, -1, -1):
        end = o.today - timedelta(days=n * step)
        span = Span(end - timedelta(days=step - 1), end)
        short = per == "day" and last <= 7
        out.append((_WEEK[o.lang][end.weekday()] if short else o.day(span.start), span))
    return out


@dataclass
class _Reader:
    """Works out the blocks of one view; the same query is asked only once."""

    db: AsyncSession
    o: Opened
    scope: ColumnElement[bool] | None
    since: date
    _facts: dict[str | None, Facts] = field(default_factory=dict)

    async def facts(self, query: str | None) -> Facts:
        if query not in self._facts:
            where = [
                w for w in (self.scope, await compiled(self.db, self.o, query)) if w is not None
            ]
            self._facts[query] = await load(
                self.db, self.o.user, where, self.since, self.o.today, self.o.tz
            )
        return self._facts[query]

    def named(self, facts: Facts, by: str, key: Key) -> str:
        if key is None:
            return self.o.tr(*_BY[by][2:])
        if key in facts.names:
            return facts.names[key][:200]
        word = str(key)
        return self.o.tr(word.capitalize(), _WORDS[word]) if word in _WORDS else word

    async def tiles(self, b: spec.TilesSpec) -> Block:
        facts = await self.facts(b.query)
        items = []
        for m in b.metrics:
            now = facts.value(m, self.o.span)
            item: Block = {"label": self.o.metric(m), "value": self._shown(m, now)}
            if m == "late":
                item["tone"] = "bad" if now else "neutral"
                mine = facts.value(m, self.o.span, facts.group("assignee").get(self.o.user.id, []))
                if mine:
                    n = int(mine)
                    item["hint"] = self.o.tr(
                        f"{n} {'is' if n == 1 else 'are'} yours",
                        f"{n} {'es tuyo' if n == 1 else 'son tuyos'}",
                    )
            elif m != "open" and b.compare == "previous":
                item |= self._change(m, now, facts.value(m, self.o.before))
            items.append(item)
        return {"type": "tiles", "title": b.title, "items": items}

    def _shown(self, metric: str, value: float | None) -> float | str:
        if value is None:
            return self.o.tr("No data", "Sin datos")
        if metric == "on_time":
            return f"{value:g}%"
        return f"{value:g} h" if metric == "hours" else value

    def _change(self, metric: str, now: float | None, before: float | None) -> Block:
        if now is None or before is None:
            return {}
        diff = round(now - before, 1)
        than = (
            self.o.tr("the week before", "la semana anterior")
            if self.o.range == "week"
            else self.o.tr("the 4 weeks before", "las 4 semanas anteriores")
        )
        if not diff:
            return {"delta": f"{self.o.tr('Same as', 'Igual que')} {than}", "tone": "neutral"}
        plain = metric in ("created", "hours")
        tone = "neutral" if plain else "good" if diff > 0 else "bad"
        return {"delta": f"{'+' if diff > 0 else ''}{diff:g} vs {than}", "tone": tone}

    async def _chart(
        self, b: spec.BarsSpec | spec.LineSpec, per: spec.Period, last: int, split: str | None
    ) -> Block:
        facts = await self.facts(b.query)
        axis = buckets(self.o, per, last)
        series = [
            {"name": name, "values": [facts.value(b.metric, s, rows) or 0 for _, s in axis]}
            for name, rows in self._series(
                facts, split, b.metric, Span(axis[0][1].start, self.o.today)
            )
        ]
        title = b.title or f"{self.o.metric(b.metric)} {self.o.tr(*_PER[per])}"
        labels = [label for label, _ in axis]
        return {"type": b.type, "title": title, "x": labels, "series": series, "goal": b.goal}

    def _series(
        self, facts: Facts, split: str | None, metric: spec.Metric, span: Span
    ) -> list[tuple[str, list[Fact]]]:
        if split is None:
            return [(self.o.metric(metric), facts.rows)]
        if split == "kind":
            people: list[Fact] = []
            agents: list[Fact] = []
            nobody: list[Fact] = []
            for f in facts.rows:
                who = f.dims["assignee"][0]
                (nobody if who is None else agents if who in facts.agents else people).append(f)
            found = [
                (self.o.tr("Agents", "Agentes"), agents),
                (self.o.tr("People", "Personas"), people),
                (self.o.tr("Unassigned", "Sin asignar"), nobody),
            ]
            some = [(name, rows) for name, rows in found if facts.value(metric, span, rows)]
            return some or [(self.o.metric(metric), [])]
        groups = facts.group(split)
        ranked = sorted(groups, key=lambda k: -(facts.value(metric, span, groups[k]) or 0))
        ranked = [k for k in ranked if facts.value(metric, span, groups[k])]
        most = ranked if len(ranked) <= MAX_SERIES else ranked[: MAX_SERIES - 1]
        out = [(self.named(facts, split, k), groups[k]) for k in most]
        if len(most) < len(ranked):
            rest = [f for k in ranked[len(most) :] for f in groups[k]]
            out.append((self.o.tr("Others", "Otros"), rest))
        return out or [(self.o.metric(metric), [])]

    async def bars(self, b: spec.BarsSpec) -> Block:
        week = self.o.range == "week"
        out = await self._chart(b, "day" if week else "week", 7 if week else 4, b.split)
        return out | {"stacked": len(out["series"]) > 1}

    async def line(self, b: spec.LineSpec) -> Block:
        return await self._chart(b, b.x, b.last, None)

    async def barlist(self, b: spec.BarlistSpec) -> Block:
        facts = await self.facts(b.query)
        found = [
            (self.named(facts, b.by, k), facts.value(b.metric, self.o.span, rows))
            for k, rows in facts.group(b.by).items()
        ]
        rows = sorted(((n, v) for n, v in found if v), key=lambda x: (-x[1], x[0].lower()))
        whose = ("person", "persona") if b.by == "assignee" else _BY[b.by][:2]
        title = b.title or " ".join(
            (self.o.metric(b.metric), self.o.tr("by", "por"), self.o.tr(*whose).lower())
        )
        if not rows:
            return self._nothing(title)
        items = [{"label": n, "value": v} for n, v in rows[: b.limit]]
        unit = {"hours": "h", "on_time": "%"}.get(b.metric)
        return {"type": "barlist", "title": title, "items": items, "unit": unit}

    async def table(self, b: spec.TableSpec) -> Block:
        facts = await self.facts(b.query)
        columns = list(dict.fromkeys(b.columns))
        sort = b.sort if b.sort in columns else columns[0]
        found: list[tuple[float, str, dict[str, float | None]]] = []
        for k, group in facts.group(b.rows).items():
            values: dict[str, float | None] = {
                m: facts.value(m, self.o.span, group) for m in columns
            }
            if any(values.values()):
                order = -(values[sort] or 0)
                found.append((order, self.named(facts, b.rows, k), values))
        found.sort(key=lambda r: (r[0], r[1].lower()))
        rows = [{"name": name} | values for _, name, values in found[: b.limit]]
        head = [{"key": "name", "label": self.o.tr(*_BY[b.rows][:2])}] + [
            {
                "key": m,
                "label": self.o.metric(m) + (" %" if m == "on_time" else ""),
                "align": "right",
            }
            for m in columns
        ]
        title = b.title or self.o.tr("Detail", "Detalle")
        if not found:
            return self._nothing(title)
        return {
            "type": "table",
            "title": title,
            "columns": head,
            "rows": rows,
            "sort": sort,
        }

    def _nothing(self, title: str) -> Block:
        return {
            "type": "note",
            "text": f"{title}. {self.o.tr('Nothing here yet.', 'Todavía no hay nada.')}",
        }

    async def list(self, b: spec.ListSpec) -> Block:
        q = await _compile(self.db, self.o, b.query)
        base = search.base_query(self.o.user).where(q.where)
        if self.scope is not None:
            base = base.where(self.scope)
        total = await self.db.scalar(select(func.count()).select_from(base.subquery())) or 0
        found = await self.db.execute(
            base.add_columns(Project.key).order_by(*q.order_by).limit(b.limit)
        )
        title = b.title or "Tickets"
        if total > b.limit:
            title += self.o.tr(f" ({b.limit} of {total})", f" ({b.limit} de {total})")
        rows = [self._ticket(t, key) for t, key in found]
        return {"type": "list", "title": title, "tickets": rows, "empty": b.empty}

    def _ticket(self, t: Ticket, project: str) -> Block:
        late = (self.o.today - t.due_date).days if t.due_date else 0
        done = t.resolved_at is not None
        note = self.o.tr(
            f"{late} {'day' if late == 1 else 'days'} late",
            f"{late} {'día' if late == 1 else 'días'} tarde",
        )
        return {
            "key": f"{project}-{t.number}",
            "title": t.title[:200],
            "status": t.status.name,
            "assignee": t.assignee.display_name if t.assignee else None,
            "due": self.o.day(t.due_date) if t.due_date else None,
            "note": note if late > 0 and not done else None,
        }

    async def waves(self, b: spec.WavesSpec) -> Block:
        access = await project_access(self.db, self.o.user, b.project)
        milestone = await planning.get_milestone(self.db, access.project, b.milestone)
        found = await milestone_waves.milestone_waves(
            self.db, self.o.user, access.project, milestone
        )
        shown = wave_blocks.blocks(found, self.o.lang)
        if len(shown) < 2:  # no tickets yet
            return shown[0]
        waves, load_ = (t["blocks"] for t in shown[1]["tabs"])
        title = b.title or f"{access.project.key} · {milestone.name}"
        block: Block = waves[0] if b.show == "waves" else load_[0]
        return block if block["type"] == "note" else block | {"title": title}

    async def branches(self, b: spec.BranchesSpec) -> Block:
        access = await project_access(self.db, self.o.user, b.project)
        found = await branch_tree.trees(self.db, self.o.user, access.project, b.repo)
        block = branch_blocks.branches(found[0], self.o.lang) if found else None
        if block is None:
            return branch_blocks.nothing(self.o.lang)
        return block | {"title": b.title or f"{access.project.key} · {found[0].repo.name}"}

    async def tabs(self, b: spec.TabsSpec) -> Block:
        shown = []
        for t in b.tabs:
            inside = [await self.block(x) for x in t.blocks if self.shows(x)]
            if inside:
                shown.append({"label": t.label, "blocks": inside})
        if not shown:
            return self._nothing(self.o.tr("Tabs", "Pestañas"))
        return {"type": "tabs", "tabs": shown}

    def shows(self, b: Any) -> bool:
        return bool(b.only in (None, self.o.range))

    async def block(self, b: Any) -> Block:
        draw: Callable[[Any], Awaitable[Block]] | None = getattr(self, b.type, None)
        if draw is None:  # what someone wrote is shown as they wrote it
            written: Block = b.model_dump(exclude={"only"}, exclude_none=True)
            return view_blocks.validate(written)
        return view_blocks.validate(await draw(b))


async def _compile(db: AsyncSession, o: Opened, query: str) -> Any:
    return await search.compile_rql(db, o.user, query, timezone=o.tz)


async def compiled(db: AsyncSession, o: Opened, query: str | None) -> ColumnElement[bool] | None:
    if not query:
        return None
    where: ColumnElement[bool] = (await _compile(db, o, query)).where
    return where


def _since(o: Opened, blocks: list[Any]) -> date:
    """The first day any of its figures looks at."""
    first = o.before.start
    for b in spec.leaves(blocks):
        if b.type == "line":
            first = min(first, buckets(o, b.x, b.last)[0][1].start)
    return first


async def check(db: AsyncSession, o: Opened, query: str | None, blocks: list[Any]) -> None:
    """Before saving or showing it for the first time: its searches and its milestones exist
    for whoever makes it."""
    asked = [("query", query)] + [
        (f"blocks.{i}.query", getattr(leaf, "query", None))
        for i, b in enumerate(blocks)
        for leaf in spec.leaves([b])
    ]
    for where, q in asked:
        try:
            await compiled(db, o, q)
        except RQLError as exc:
            raise ValidationFailed(
                f"{where}: {exc.detail}", errors=[{"field": where, "message": exc.detail}]
            ) from None
    for i, b in enumerate(blocks):
        for leaf in spec.leaves([b]):
            if leaf.type == "waves":
                try:
                    access = await project_access(db, o.user, leaf.project)
                    await planning.get_milestone(db, access.project, leaf.milestone)
                except NotFound as exc:
                    raise ValidationFailed(
                        f"blocks.{i}: {exc.detail}",
                        errors=[{"field": f"blocks.{i}.milestone", "message": exc.detail}],
                    ) from None
            if leaf.type == "branches":
                try:
                    access = await project_access(db, o.user, leaf.project)
                    if leaf.repo:
                        await project_context.get_repo(db, access.project, leaf.repo)
                except NotFound as exc:
                    raise ValidationFailed(
                        f"blocks.{i}: {exc.detail}",
                        errors=[{"field": f"blocks.{i}.repo", "message": exc.detail}],
                    ) from None


async def render(db: AsyncSession, o: Opened, query: str | None, blocks: list[Any]) -> list[Block]:
    """The blocks as the kit draws them, one for each that shows in this range. One that can't
    be worked out for this person says so and leaves the rest alone."""
    reader = _Reader(db, o, None, _since(o, blocks))
    unseen = o.tr(
        "This block uses something you can't see.", "Este bloque usa algo que no puedes ver."
    )
    out = []
    try:
        reader.scope = await compiled(db, o, query)
    except ProblemError:
        return [{"type": "note", "tone": "info", "text": unseen}]
    for b in blocks:
        if not reader.shows(b):
            continue
        try:
            out.append(await reader.block(b))
        except ProblemError:
            out.append({"type": "note", "tone": "info", "text": unseen})
    return out
