"""Rayo's comment on a new ticket (RAD-190, ADR 0069): its estimate in minutes with agents, and
a proposal in To approve when tickets like it take clearly more or less than normal.

The text is a template and the numbers are arithmetic, so nothing here runs an agent or calls a
model (ADR 0052). It happens only while Rayo is on and may comment in the project.
"""

import logging
import re
from typing import Literal

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from radicle.docket.db.models import AgentProfile, Project, Ticket, TicketType, User
from radicle.docket.services import comments, estimates
from radicle.docket.services.tickets import load_ticket
from radicle.docket.services.wave_blocks import duration
from radicle.platform.errors import ProblemError

log = logging.getLogger(__name__)

AGENT = "rayo"
Lang = Literal["en", "es"]

_WORD = re.compile(r"[a-záéíóúñü]+")
_ES = frozenset("de la el que en los las para con una un se por al del como cuando y lo".split())
_EN = frozenset("the of to and for with is a on in when an it that from as by or not".split())


def language(text: str) -> Lang:
    """The language a ticket is written in, by its most common words."""
    words = _WORD.findall(text.lower())
    spanish = sum(w in _ES for w in words)
    return "es" if spanish > sum(w in _EN for w in words) else "en"


def _fact(reading: estimates.Reading, lang: Lang) -> str:
    """What closed tickets like it did, without the full stop."""
    g = reading.group
    if g is None:
        return ""
    es = lang == "es"
    who = {
        "area": f"los tickets de {g.name}" if es else f"{g.name} tickets",
        "tag": f"los tickets con el tag {g.name}" if es else f"tickets tagged {g.name}",
        "type": {
            "bug": "los bugs" if es else "bugs",
            "task": "las tareas" if es else "tasks",
        }.get(g.name, g.name),
    }[g.by]
    if es:
        return (
            f"En {reading.project}, {who} tardaron {g.factor:.1f} veces lo normal "
            f"({g.cases} cerrados)"
        )
    return (
        f"In {reading.project}, {who} took {g.factor:.1f} times what is normal ({g.cases} closed)"
    )


def _then(reading: estimates.Reading, lang: Lang) -> str:
    if reading.suggested_hours is None:
        return "lo dejo igual" if lang == "es" else "I leave it as it is"
    new = f"{float(reading.suggested_hours):g} h"
    if lang == "es":
        return f"propuse cambiarlo a {new} en Por aprobar"
    return f"I proposed {new} in To approve"


def _basis(reading: estimates.Reading, lang: Lang) -> str:
    n, key = reading.calibration.cases, reading.project
    es = {
        "project": f"Sale de {n} tickets cerrados de {key} con tiempo medido.",
        "instance": f"{key} tiene pocos tickets con tiempo medido: sale de {n} de tus proyectos.",
        "starting": f"{key} tiene pocos tickets con tiempo medido: uso el punto de partida de "
        f"Radicle, de {n} tickets.",
    }
    en = {
        "project": f"From {n} closed tickets of {key} with a measured time.",
        "instance": f"{key} has few tickets with a measured time: this comes from {n} across "
        "your projects.",
        "starting": f"{key} has few tickets with a measured time: this is Radicle's starting "
        f"point, from {n} tickets.",
    }
    return (es if lang == "es" else en)[reading.calibration.source]


def body(reading: estimates.Reading, lang: Lang) -> str:
    likely, most = duration(reading.minutes), duration(reading.minutes_max)
    # A time below half the estimate is an agent's; close to it, people did the work.
    agents = reading.minutes < reading.hours * 30
    if lang == "es":
        what = "Con agentes" if agents else "Lo probable"
        first = f"Estimado: {reading.hours:g} h. **{what}: ~{likely} (hasta {most}).**"
    else:
        what = "With agents" if agents else "Likely"
        first = f"Estimate: {reading.hours:g} h. **{what}: ~{likely} (up to {most}).**"
    so = "así que" if lang == "es" else "so"
    fact = _fact(reading, lang)
    second = f"{fact}, {so} {_then(reading, lang)}." if fact else ""
    return " ".join(p for p in (first, second, _basis(reading, lang)) if p)


async def _agent(db: AsyncSession) -> User | None:
    found: User | None = await db.scalar(
        select(User)
        .join(AgentProfile, AgentProfile.user_id == User.id)
        .where(AgentProfile.builtin == AGENT, User.is_active.is_(True))
    )
    return found


async def on_create(db: AsyncSession, project: Project, ticket: Ticket) -> None:
    """Never stops a ticket from being created: what goes wrong is logged."""
    if not ticket.estimate_hours or ticket.type is TicketType.draft:
        return
    agent = await _agent(db)
    if agent is None:
        return
    key = f"{project.key}-{ticket.number}"
    try:
        async with db.begin_nested():
            await _comment(db, agent, key)
    except ProblemError:
        log.debug("%s may not comment on %s", AGENT, key)  # not a member, or a restricted ticket
    except Exception:
        log.exception("Could not comment the estimate of %s", key)


async def _comment(db: AsyncSession, agent: User, key: str) -> None:
    access, ticket = await load_ticket(db, agent, key, write=True, permission="comment.create")
    reading = await estimates.read_ticket(db, agent, ticket, access.project)
    lang = language(f"{ticket.title} {ticket.description_md}")
    if reading.suggested_hours is not None:
        why = f"{_fact(reading, lang)}. {_basis(reading, lang)}"
        await estimates.propose(db, agent, key, hours=reading.suggested_hours, reason=why)
    await comments.add_comment(db, access, ticket, body(reading, lang))


__all__ = ["body", "language", "on_create"]
