"""A milestone's waves and load as blocks of the UI kit (RAD-177, RAD-214): the same view in
the chat, for get_milestone_waves, and in a Docs page."""

from typing import Any, Literal

from radicle.docket.db.models import TicketType
from radicle.docket.services.milestone_waves import Load, Waves, WaveTicket
from radicle.platform.services import view_blocks

Lang = Literal["en", "es"]
Block = dict[str, Any]
# What a block of the kit takes.
MAX_WAVES = 20
MAX_TICKETS = 60
TYPES = {
    TicketType.task: ("Tasks", "Tareas"),
    TicketType.bug: ("Bugs", "Bugs"),
    TicketType.draft: ("Drafts", "Borradores"),
}


def _number(value: float) -> str:
    return f"{value:.1f}".removesuffix(".0")


def duration(minutes: int) -> str:
    """45 min, 1.5 h: from an hour and a half on, hours read better."""
    return f"{minutes} min" if minutes < 90 else f"{_number(minutes / 60)} h"


class _View:
    def __init__(self, found: Waves, lang: Lang) -> None:
        self.found = found
        self.es = lang == "es"
        self.rows = [t for w in found.waves for t in w.tickets]
        # With no minutes yet, the hours by hand say how big each ticket is.
        self.timed = found.total.minutes is not None
        self.by_hours = any(t.ticket.estimate_hours for t in self.rows)

    def tr(self, en: str, es: str) -> str:
        return es if self.es else en

    def up_to(self, load: Load) -> str:
        if load.minutes is None:
            return self.tr("{} h by hand", "{} h a mano").format(_number(load.hours))
        most = load.minutes_max or load.minutes
        likely = duration(load.minutes)
        if most == load.minutes:
            return likely
        return f"{likely} ({self.tr('up to', 'hasta')} {duration(most)})"

    def tiles(self) -> Block:
        total = self.found.total
        items: list[Block] = [
            {
                "label": self.tr("Done", "Listos"),
                "value": self.tr("{} of {}", "{} de {}").format(total.done, total.tickets),
            },
            {"label": self.tr("By hand", "A mano"), "value": f"{_number(total.hours)} h"},
        ]
        if total.minutes is not None and total.minutes_max is not None:
            items += [
                {"label": self.tr("With agents", "Con agentes"), "value": duration(total.minutes)},
                {"label": self.tr("At most", "Máximo"), "value": duration(total.minutes_max)},
            ]
        else:
            items.append({"label": self.tr("Waves", "Olas"), "value": len(self.found.waves)})
        return {"type": "tiles", "items": items}

    def _card(self, row: WaveTicket) -> Block:
        t = row.ticket
        hours = float(t.estimate_hours or 0)
        size = hours if self.by_hours else float(t.agent_minutes or 0)
        labels = [f"{_number(hours)} h"] if hours else []
        labels += [duration(t.agent_minutes)] if t.agent_minutes else []
        early = self.tr("Waits for {}, which is not before", "Espera a {}, que no va antes")
        return {
            "key": row.key,
            "title": t.title[:200],
            "state": t.status.category.value,
            "size": size or None,
            "size_label": " · ".join(labels) or None,
            "warning": early.format(", ".join(row.early)) if row.early else None,
        }

    def waves(self) -> list[Block]:
        waves = self.found.waves
        shown = sum(len(w.tickets[:MAX_TICKETS]) for w in waves[:MAX_WAVES])
        block = {
            "type": "waves",
            "waves": [
                {
                    "label": f"{self.tr('Wave', 'Ola')} {w.number}",
                    "detail": self.up_to(w.load),
                    "current": w.number == self.found.current,
                    "tickets": [self._card(t) for t in w.tickets[:MAX_TICKETS]],
                }
                for w in waves[:MAX_WAVES]
            ],
        }
        if shown == len(self.rows):
            return [block]
        text = self.tr("More tickets not shown here: {}.", "Tickets que no se muestran aquí: {}.")
        return [block, {"type": "note", "text": text.format(len(self.rows) - shown)}]

    def _size(self, row: WaveTicket) -> tuple[float, float]:
        t = row.ticket
        if not self.timed:
            hours = float(t.estimate_hours or 0)
            return hours, hours
        return t.agent_minutes or 0, t.agent_minutes_max or t.agent_minutes or 0

    def load(self) -> list[Block]:
        sized = sorted((t for t in self.rows if self._size(t)[0]), key=self._size, reverse=True)
        if not sized:
            text = self.tr("No ticket has an estimate yet.", "Ningún ticket tiene estimación.")
            return [{"type": "note", "text": text}]
        unit = "min" if self.timed else "h"
        kinds: dict[TicketType, list[WaveTicket]] = {}
        for row in sized:
            kinds.setdefault(row.ticket.type, []).append(row)
        by_type = [
            {
                "label": f"{TYPES[kind][self.es]} ({len(rows)})",
                "value": sum(self._size(r)[0] for r in rows),
                "most": sum(self._size(r)[1] for r in rows) if self.timed else None,
            }
            for kind, rows in kinds.items()
        ]
        per_ticket = [
            {
                "label": f"{r.key} {r.ticket.title}"[:200],
                "value": self._size(r)[0],
                "most": self._size(r)[1] if self.timed else None,
            }
            for r in sized[:MAX_TICKETS]
        ]
        out: list[Block] = [
            {
                "type": "barlist",
                "title": self.tr("By ticket", "Por ticket"),
                "items": per_ticket,
                "unit": unit,
            },
            {
                "type": "barlist",
                "title": self.tr("By type, one after another", "Por tipo, uno tras otro"),
                "items": by_type,
                "unit": unit,
            },
        ]
        missing = len(self.rows) - len(sized)
        if missing:
            text = self.tr(
                "{} without an estimate: not in these totals.",
                "{} sin estimación: no cuentan en estos totales.",
            )
            out.append({"type": "note", "text": text.format(missing)})
        return out


def blocks(found: Waves, lang: Lang = "en") -> list[Block]:
    """Figures on top, then the waves and the load in tabs."""
    view = _View(found, lang)
    if not view.rows:
        text = view.tr("This milestone has no tickets yet.", "Este milestone no tiene tickets.")
        return [view_blocks.validate({"type": "note", "text": text})]
    tabs = [
        {"label": view.tr("Waves", "Olas"), "blocks": view.waves()},
        {"label": view.tr("Load", "Carga"), "blocks": view.load()},
    ]
    return [view_blocks.validate(b) for b in (view.tiles(), {"type": "tabs", "tabs": tabs})]
