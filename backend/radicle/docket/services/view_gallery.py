"""The UI kit with the data of a project (RAD-202): every block filled from its tickets,
milestones and flows, with the MCP tool that draws it in the chat and a prompt to ask for it.
A block the project has nothing for yet shows the kit's example and says so."""

from __future__ import annotations

from collections import defaultdict
from dataclasses import dataclass, field
from typing import Any

from sqlalchemy import Select, case, func, select
from sqlalchemy.ext.asyncio import AsyncSession

from radicle.docket.db.models import (
    Area,
    EventType,
    Milestone,
    MilestoneStatus,
    Project,
    Status,
    StatusCategory,
    Ticket,
    TicketEvent,
)
from radicle.docket.services import flows, planning, search, view_render, view_spec
from radicle.docket.services.access import project_access
from radicle.docket.services.flow_graph import parse
from radicle.docket.services.view_render import Block, Opened
from radicle.platform.services import view_blocks, view_samples
from radicle.platform.services.markdown import parse_checklist

COMPOSE = "compose_view"
# The tool that draws each one in the chat, when it isn't compose_view.
TOOLS = {
    "waves": "get_milestone_waves",
    "branches": "list_branches",
    "confirm": "save_view",
}
MAX_STEPS = 12
MAX_STAGES = 8
MAX_TEXT = 4000
AREAS, PER_AREA = 3, 3


@dataclass(frozen=True)
class Sample:
    """One block of the kit as this person would see it in the chat."""

    spec: view_blocks.Spec
    data: Block
    live: bool  # False: the kit's example, the project has nothing to draw it with
    tool: str
    prompt: str


@dataclass
class _Gallery:
    db: AsyncSession
    o: Opened
    project: Project
    # What the prompts name: the milestone, tickets and flow that were drawn.
    named: dict[str, str] = field(default_factory=dict)

    def tickets(self) -> Select[Any]:
        """The project's tickets this person can see."""
        return search.base_query(self.o.user).where(Ticket.project_id == self.project.id)

    async def milestone(self) -> Milestone | None:
        """The one people are in: open, and the most work under way."""
        seen = self.tickets().with_only_columns(Ticket.id)
        going = func.count().filter(Status.category == StatusCategory.in_progress)
        found: Milestone | None = await self.db.scalar(
            select(Milestone)
            .join(Ticket, Ticket.milestone_id == Milestone.id)
            .join(Status, Status.id == Ticket.status_id)
            .where(Milestone.project_id == self.project.id, Ticket.id.in_(seen))
            .group_by(Milestone.id)
            .order_by(
                (Milestone.status == MilestoneStatus.open).desc(), going.desc(), func.count().desc()
            )
            .limit(1)
        )
        return found

    async def figures(self, milestone: Milestone | None) -> list[Block]:
        """The blocks that ask Radicle for their numbers, as a custom view does."""
        tr, key = self.o.tr, self.project.key
        asked: list[Block] = [
            {"type": "tiles", "metrics": ["closed", "late", "on_time", "hours"]},
            {"type": "bars", "split": "kind"},
            {"type": "line", "last": 8},
            {"type": "barlist"},
            {
                "type": "table",
                "title": tr("By area", "Por área"),
                "rows": "area",
                "columns": ["open", "closed", "hours"],
                "limit": 8,
            },
            {
                "type": "list",
                "title": tr("Open, the most urgent first", "Abiertos, lo más urgente primero"),
                "query": "category != done ORDER BY priority DESC",
                "limit": 5,
            },
            {
                "type": "tabs",
                "tabs": [
                    {"label": tr("People", "Personas"), "blocks": [{"type": "barlist"}]},
                    {
                        "label": tr("Areas", "Áreas"),
                        "blocks": [{"type": "barlist", "by": "area", "metric": "open"}],
                    },
                ],
            },
        ]
        if milestone is not None:
            asked.append({"type": "waves", "project": key, "milestone": milestone.name})
        asked.append({"type": "branches", "project": key})
        specs = view_spec.parse(asked)
        return await view_render.render(self.db, self.o, f"project = {key}", specs)

    def note(self, tiles: Block) -> Block:
        closed, late = (int(i["value"]) for i in tiles["items"][:2])
        name = self.project.name
        text = self.o.tr(
            f"{name} closed {closed} {'ticket' if closed == 1 else 'tickets'} in the last 7 days. ",
            f"{name} cerró {closed} {'ticket' if closed == 1 else 'tickets'} en 7 días. ",
        ) + (
            self.o.tr(f"{late} late.", f"{late} {'atrasado' if late == 1 else 'atrasados'}.")
            if late
            else self.o.tr("Nothing is late.", "Nada va tarde.")
        )
        return {"type": "note", "tone": "warn" if late else "ok", "text": text}

    async def timeline(self) -> Block | None:
        found = [m for m in await planning.list_milestones(self.db, self.project) if m.target_date]
        if not found:
            return None
        items = []
        for m in found[-6:]:
            closed = m.status is not MilestoneStatus.open
            going = not closed and m.name == self.named.get("milestone")
            status = "done" if closed else "in_progress" if going else "planned"
            day = self.o.day(m.target_date) if m.target_date else None
            items.append({"date": day, "title": m.name, "status": status})
        return {"type": "timeline", "title": "Milestones", "items": items}

    async def stepper(self) -> Block | None:
        """The checklist of the ticket someone is on."""
        going = case((Status.category == StatusCategory.in_progress, 0), else_=1)
        found = await self.db.scalars(
            self.tickets()
            .where(Ticket.description_md.contains("- ["))
            .order_by(going, Ticket.updated_at.desc())
            .limit(20)
        )
        for t in found:
            items = parse_checklist(t.description_md)
            if not 2 <= len(items) <= MAX_STEPS:
                continue
            here = next((i.index for i in items if not i.checked), None)
            started = any(i.checked for i in items)
            steps = [
                {
                    "label": i.text[:200] or "·",
                    "status": "done"
                    if i.checked
                    else "current"
                    if started and i.index == here
                    else "next",
                }
                for i in items
            ]
            self.named["ticket"] = key = f"{self.project.key}-{t.number}"
            return {"type": "stepper", "title": f"{key} · {t.title}"[:120], "steps": steps}
        return None

    async def tree(self, milestone: Milestone | None) -> Block | None:
        """The milestone, its areas and the first tickets of each."""
        if milestone is None:
            return None
        found = await self.db.execute(
            self.tickets()
            .outerjoin(Area, Area.id == Ticket.area_id)
            .add_columns(Area.name)
            .where(Ticket.milestone_id == milestone.id)
            .order_by(Ticket.number)
        )
        areas: dict[str, list[Ticket]] = defaultdict(list)
        for t, name in found:
            areas[name or self.o.tr("No area", "Sin área")].append(t)

        def more(n: int, en: str, es: str) -> list[Block]:
            s = "" if n == 1 else "s"
            return [{"label": self.o.tr(f"{n} more {en}{s}", f"{n} {es}{s} más")}] if n > 0 else []

        def area(name: str, tickets: list[Ticket]) -> Block:
            leaves = [
                {
                    "label": t.title[:200],
                    "key": f"{self.project.key}-{t.number}",
                    "status": t.status.name,
                }
                for t in tickets[:PER_AREA]
            ]
            return {
                "label": name,
                "children": leaves + more(len(tickets) - PER_AREA, "ticket", "ticket"),
            }

        biggest = sorted(areas.items(), key=lambda a: (-len(a[1]), a[0]))
        shown = [area(*a) for a in biggest[:AREAS]] + more(len(areas) - AREAS, "area", "área")
        root = {"label": milestone.name[:200], "children": shown}
        return {"type": "tree", "root": root}

    async def diff(self) -> Block | None:
        """The last change to a description."""
        seen = self.tickets().with_only_columns(Ticket.id)
        found = await self.db.execute(
            select(TicketEvent, Ticket.number)
            .join(Ticket, Ticket.id == TicketEvent.ticket_id)
            .where(
                TicketEvent.ticket_id.in_(seen),
                TicketEvent.event_type == EventType.field_changed.value,
                TicketEvent.field == "description_md",
            )
            .order_by(TicketEvent.id.desc())
            .limit(20)
        )
        for event, number in found:
            old, new = event.old_value, event.new_value
            if not (isinstance(old, str) and isinstance(new, str) and old.strip() and new.strip()):
                continue
            if max(len(old), len(new)) > MAX_TEXT:
                continue
            self.named["changed"] = key = f"{self.project.key}-{number}"
            return {
                "type": "diff",
                "title": self.o.tr(f"Description of {key}", f"Descripción de {key}"),
                "before": {"label": self.o.tr("Before", "Antes"), "text": old},
                "after": {"label": self.o.tr("After", "Después"), "text": new},
            }
        return None

    async def pipeline(self) -> Block | None:
        """A flow of the project, or one of the templates it can use."""
        found = await flows.list_flows(self.db, self.o.user, self.project.key)
        for view in sorted(found, key=lambda v: v.flow.project_id is None):
            if view.published is None:
                continue
            stages = parse(view.published.definition).stages
            if len(stages) > MAX_STAGES:
                continue
            self.named["flow"] = view.flow.name
            return {
                "type": "pipeline",
                "title": view.flow.name[:120],
                "input": self.o.tr("A ticket", "Un ticket"),
                "steps": [{"label": s.name, "detail": s.role} for s in stages],
                "output": stages[-1].deliverable[:200] or stages[-1].name,
            }
        return None

    def confirm(self) -> Block:
        """What the chat asks before it saves a view."""
        title = self.o.tr(f"The week of {self.project.name}", f"Semana de {self.project.name}")
        return {
            "type": "confirm",
            "ask": self.o.tr(
                f"I save it in Radicle's Views as {title}. Save it?",
                f"La guardo en Vistas de Radicle como {title}. ¿La guardo?",
            ),
            "action": TOOLS["confirm"],
            "arguments": {"title": title[:120]},
            "yes": self.o.tr("Yes, save it", "Sí, guardar"),
        }

    def prompt(self, block: str) -> str:
        """What to ask in the chat, with the names of what is drawn. It names the tool and the
        block, so the agent draws it instead of reading the tickets and telling it."""
        tr, p = self.o.tr, f"{self.project.name} ({self.project.key})"
        m = self.named.get("milestone") or tr("the current milestone", "el milestone actual")
        k = self.named.get("ticket") or tr("one ticket", "un ticket")
        c = self.named.get("changed") or tr("one ticket", "un ticket")
        f = self.named.get("flow") or tr("one flow", "un flujo")
        ask = {
            "tiles": tr(
                f"Draw how {p} is doing this week: closed, late, on time and hours.",
                f"Dibuja cómo va {p} esta semana: cerrados, atrasados, a tiempo y horas.",
            ),
            "bars": tr(
                f"Draw in bars what {p} closed each day, people and agents apart.",
                f"Dibuja en barras lo que cerró {p} cada día, personas y agentes por separado.",
            ),
            "line": tr(
                f"Draw a line with what {p} closed per week in the last 8 weeks.",
                f"Dibuja una línea con lo que cerró {p} por semana en las últimas 8.",
            ),
            "barlist": tr(
                f"Draw who closed the most in {p} this week.",
                f"Dibuja quién cerró más en {p} esta semana.",
            ),
            "table": tr(
                f"Put the areas of {p} in a table: open, closed and hours.",
                f"Pon en una tabla las áreas de {p}: abiertos, cerrados y horas.",
            ),
            "list": tr(
                f"Show me a list of what is open in {p}, the most urgent first.",
                f"Enséñame en una lista lo abierto de {p}, lo más urgente primero.",
            ),
            "timeline": tr(
                f"Draw the milestones of {p} on a timeline.",
                f"Dibuja los milestones de {p} en una línea de tiempo.",
            ),
            "stepper": tr(
                f"Draw the checklist of {k} of {p} as steps: which are done and what comes next.",
                f"Dibuja el checklist de {k} de {p} como pasos: cuáles van y qué sigue.",
            ),
            "tree": tr(
                f"Draw {m} of {p} as a tree, with its tickets by area.",
                f"Dibuja {m} de {p} como árbol, con sus tickets por área.",
            ),
            "diff": tr(
                f"Show me what changed in the description of {c} of {p}, before and after.",
                f"Enséñame qué cambió en la descripción de {c} de {p}, antes y después.",
            ),
            "pipeline": tr(
                f"Draw the flow {f} of {p}: what goes in, its steps and what comes out.",
                f"Dibuja el flujo {f} de {p}: qué entra, sus pasos y qué sale.",
            ),
            "waves": tr(
                f"Draw the waves of {m} of {p}: what goes together and what waits.",
                f"Dibuja las olas de {m} de {p}: qué va junto y qué espera.",
            ),
            "branches": tr(
                f"What branches are there in {p}, where does each come from and how far is it?",
                f"¿Qué ramas hay en {p}, de dónde sale cada una y en qué etapa va?",
            ),
            "note": tr(
                f"Sum up in a note how {p} is doing this week.",
                f"Resume en una nota cómo va {p} esta semana.",
            ),
            "confirm": tr(
                f"Put together a view of how {p} is doing and save it.",
                f"Arma una vista de cómo va {p} y guárdala.",
            ),
            "tabs": tr(
                f"Draw {p} in tabs: who closes the most and what is open by area.",
                f"Dibuja {p} en pestañas: quién cierra más y lo abierto por área.",
            ),
        }[block]
        if block == "confirm":
            how = tr(
                f"Use {COMPOSE} and then save_view from Radicle.",
                f"Usa {COMPOSE} y después save_view de Radicle.",
            )
        elif block in TOOLS:
            how = tr(f"Use {TOOLS[block]} from Radicle.", f"Usa {TOOLS[block]} de Radicle.")
        else:
            how = tr(
                f"Use {COMPOSE} from Radicle with the {block} block.",
                f"Usa {COMPOSE} de Radicle con el bloque {block}.",
            )
        return f"{ask} {how}"


async def gallery(
    db: AsyncSession, o: Opened, key: str, group: str | None = None, block: str | None = None
) -> list[Sample]:
    """The blocks of the kit as this person sees them, with the data of one project."""
    access = await project_access(db, o.user, key)
    kit = view_blocks.catalog(group, block, o.lang)
    g = _Gallery(db, o, access.project)
    milestone = await g.milestone()
    if milestone is not None:
        g.named["milestone"] = milestone.name
    # A figure with nothing to show answers with a note instead of its block.
    figures = {b["type"]: b for b in await g.figures(milestone) if b["type"] != "note"}
    written = [
        g.note(figures["tiles"]),
        await g.timeline(),
        await g.stepper(),
        await g.tree(milestone),
        await g.diff(),
        await g.pipeline(),
        g.confirm(),
    ]
    drawn = figures | {b["type"]: view_blocks.validate(b) for b in written if b is not None}
    asked = view_samples.Asked(o.user, access.project.key, access.project.name, o.lang)
    specs = {s.id: s for s in view_blocks.SPECS}
    out = []
    for b in kit:
        # A block another app fills, like Docs' visuals, says its own tool and prompt.
        other = await view_samples.fill(db, b["id"], asked)
        data = other.data if other else drawn.get(b["id"])
        out.append(
            Sample(
                spec=specs[b["id"]],
                data=data or b["example"],
                live=data is not None,
                tool=other.tool if other else TOOLS.get(b["id"], COMPOSE),
                prompt=other.prompt if other else g.prompt(b["id"]),
            )
        )
    return out
