"""Where did I leave off (RAD-166): the day's summary of a notebook, counted from its dates,
never written by a model (ADR 0052). It comes as data for the app and as blocks of the UI
kit (RAD-177) for the chat, in the owner's time zone."""

import uuid
from collections.abc import Sequence
from dataclasses import dataclass
from datetime import UTC, date, datetime, timedelta
from typing import Any, Literal
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from radicle.docket.db.models import NotebookEntry, User
from radicle.platform.config import get_settings
from radicle.platform.services import view_blocks

Lang = Literal["en", "es"]
Keys = dict[uuid.UUID, str]
FOCUS = 3
WEEK = 7
DAYS = {"en": "Mon Tue Wed Thu Fri Sat Sun".split(), "es": "lun mar mié jue vie sáb dom".split()}


@dataclass(frozen=True)
class Summary:
    today: date
    pending: int
    due_today: list[NotebookEntry]
    late: list[NotebookEntry]
    left_yesterday: list[NotebookEntry]  # written yesterday and still pending
    closed_yesterday: list[NotebookEntry]
    focus: list[NotebookEntry]
    closed_by_day: list[tuple[date, int]]  # the last 7 days, today last


def zone(user: User) -> ZoneInfo:
    """The person's time zone, else the instance's (RADICLE_TIMEZONE), else UTC."""
    for name in (user.timezone, get_settings().timezone):
        try:
            return ZoneInfo(name or "UTC")
        except (ZoneInfoNotFoundError, ValueError):
            continue
    return ZoneInfo("UTC")


def _focus(pending: Sequence[NotebookEntry]) -> list[NotebookEntry]:
    """What matters most: started first, then the latest late, today's, the next due."""

    def rank(e: NotebookEntry) -> tuple[int, date, datetime]:
        group = 0 if e.started_at else 1 if e.due_date else 2
        return group, e.due_date or date.max, e.created_at

    return sorted(pending, key=rank)[:FOCUS]


async def summary(db: AsyncSession, user: User, now: datetime | None = None) -> Summary:
    tz = zone(user)
    today = (now or datetime.now(UTC)).astimezone(tz).date()

    def day(moment: datetime) -> date:
        return moment.astimezone(tz).date()

    since = datetime.combine(today - timedelta(days=WEEK), datetime.min.time(), tz)
    mine = select(NotebookEntry).where(NotebookEntry.owner_id == user.id)
    pending = list(
        await db.scalars(
            mine.where(NotebookEntry.closed_at.is_(None)).order_by(NotebookEntry.created_at)
        )
    )
    closed = list(
        await db.scalars(
            mine.where(NotebookEntry.closed_at >= since).order_by(NotebookEntry.closed_at.desc())
        )
    )
    yesterday = today - timedelta(days=1)
    closed_days = [day(e.closed_at) for e in closed if e.closed_at]
    week = [today - timedelta(days=n) for n in range(WEEK - 1, -1, -1)]
    return Summary(
        today=today,
        pending=len(pending),
        due_today=[e for e in pending if e.due_date == today],
        late=sorted((e for e in pending if e.due_date and e.due_date < today), key=_due),
        left_yesterday=[e for e in pending if day(e.created_at) == yesterday],
        closed_yesterday=[e for e in closed if e.closed_at and day(e.closed_at) == yesterday],
        focus=_focus(pending),
        closed_by_day=[(d, closed_days.count(d)) for d in week],
    )


def _due(e: NotebookEntry) -> date:
    return e.due_date or date.max


def _short(text: str, limit: int = 60, *, lower: bool = True) -> str:
    """The first line, cut to `limit`; lowercased at the start to sit inside a sentence."""
    line = text.splitlines()[0].strip()
    line = line if len(line) <= limit else line[: limit - 1] + "…"
    keep = not lower or line[1:2].isupper()  # PR, MCP...
    return line if keep else line[:1].lower() + line[1:]


def _recap(s: Summary, lang: Lang) -> str:
    y, t = len(s.closed_yesterday), len(s.due_today)
    late = ", ".join(_short(e.text) for e in s.late[:FOCUS])
    more = len(s.late) - FOCUS
    if lang == "es":
        out = f"Ayer cerraste {y}." if y else "Ayer no cerraste ninguna."
        out += f" Hoy {'vence' if t == 1 else 'vencen'} {t}" if t else " Hoy no vence nada"
        if late:
            out += f", y {'sigue atrasado' if len(s.late) == 1 else 'siguen atrasados'}: {late}"
            out += f" y {more} más" if more > 0 else ""
        return out + "."
    out = f"Yesterday you closed {y}." if y else "Yesterday you closed none."
    out += f" {t} due today" if t else " Nothing due today"
    if late:
        out += f", and still late: {late}" + (f" and {more} more" if more > 0 else "")
    return out + "."


def _when(d: date | None, today: date, lang: Lang) -> str:
    es = lang == "es"
    if d is None:
        return "Sin fecha" if es else "No date"
    label = f"{DAYS[lang][d.weekday()]} {d.day}"
    if d < today:
        return f"Venció {label}" if es else f"Was due {label}"
    if d == today:
        return "Hoy" if es else "Today"
    if d == today + timedelta(days=1):
        return "Mañana" if es else "Tomorrow"
    return label


def _rows(
    entries: Sequence[NotebookEntry], s: Summary, keys: Keys, lang: Lang
) -> list[dict[str, str | None]]:
    started = "En curso" if lang == "es" else "In progress"
    return [
        {
            "entry": _short(e.text, 120, lower=False),
            "due": started if e.started_at else _when(e.due_date, s.today, lang),
            "ticket": (keys.get(e.ticket_id) if e.ticket_id else None) or e.branch or "",
        }
        for e in entries
    ]


def blocks(s: Summary, keys: Keys, lang: Lang = "en") -> list[dict[str, Any]]:
    """The summary as kit blocks: a recap, three figures, what matters most, what was left
    from yesterday and the week. `keys` maps a linked ticket's id to its key, only the ones
    the owner can see."""

    def tr(en: str, es: str) -> str:
        return es if lang == "es" else en

    late = len(s.late)
    today_tile: dict[str, Any] = {"label": tr("Due today", "Vencen hoy"), "value": len(s.due_today)}
    if late:
        word = tr("late", "atrasado" if late == 1 else "atrasados")
        today_tile |= {"delta": f"+{late} {word}", "tone": "bad"}
    week = sum(n for _, n in s.closed_by_day)
    columns = [
        {"key": "entry", "label": tr("Item", "Pendiente")},
        {"key": "due", "label": tr("When", "Para")},
        {"key": "ticket", "label": "Ticket"},
    ]
    out: list[dict[str, Any]] = [
        {"type": "note", "tone": "warn" if late else "ok", "text": _recap(s, lang)},
        {
            "type": "tiles",
            "items": [
                {"label": tr("Pending", "Pendientes"), "value": s.pending},
                today_tile,
                {"label": tr("Closed in 7 days", "Cerradas en 7 días"), "value": week},
            ],
        },
    ]
    tables = [
        (tr("What matters most", "Lo más importante"), s.focus),
        (tr("Written yesterday, still pending", "De ayer, siguen pendientes"), s.left_yesterday),
    ]
    for title, entries in tables:
        if entries:
            rows = _rows(entries[:10], s, keys, lang)
            out.append({"type": "table", "title": title, "columns": columns, "rows": rows})
    out.append(
        {
            "type": "bars",
            "title": tr("Closed per day", "Cerradas por día"),
            "x": [DAYS[lang][d.weekday()] for d, _ in s.closed_by_day],
            "series": [
                {"name": tr("Closed", "Cerradas"), "values": [n for _, n in s.closed_by_day]}
            ],
        }
    )
    return [view_blocks.validate(b) for b in out]
