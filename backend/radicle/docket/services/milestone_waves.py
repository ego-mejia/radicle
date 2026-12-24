"""A milestone's tickets in waves (RAD-214, ADR 0061): what can be done at the same time and
what has to wait. A ticket goes in the wave it was moved to; the rest follow their blocking
links, one wave after the last ticket that blocks them. Only the tickets the user can see
count, so a restricted one never shows, not even as a gap."""

import uuid
from collections import defaultdict
from dataclasses import dataclass, field

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from radicle.docket.db.models import (
    LinkType,
    Milestone,
    Project,
    StatusCategory,
    Ticket,
    TicketLink,
    User,
)
from radicle.docket.services import search, ticket_flows
from radicle.docket.services.ticket_flows import TicketFlow


@dataclass
class Load:
    """What some tickets take. With agents, tickets of a wave run at the same time, so a wave
    lasts as long as its slowest ticket and the milestone lasts the sum of its waves."""

    tickets: int = 0
    done: int = 0
    hours: float = 0.0
    minutes: int | None = None
    minutes_max: int | None = None
    without_minutes: int = 0


@dataclass(frozen=True)
class WaveTicket:
    ticket: Ticket
    key: str
    moved: bool  # someone put it in this wave; its links did not
    blocked_by: list[str]
    early: list[str]  # blockers that are not in an earlier wave
    flow: TicketFlow | None = None  # the last run of the flow that solves it


@dataclass(frozen=True)
class Block:
    """One ticket of the milestone blocks another: an arrow of the map."""

    link: uuid.UUID
    source: str
    target: str


@dataclass
class Wave:
    number: int
    load: Load = field(default_factory=Load)
    tickets: list[WaveTicket] = field(default_factory=list)


@dataclass(frozen=True)
class Waves:
    # The furthest one under way, or the first with work left; None when all is done.
    current: int | None
    total: Load
    waves: list[Wave]
    links: list[Block] = field(default_factory=list)


def is_done(ticket: Ticket) -> bool:
    return ticket.status.category is StatusCategory.done


def current_wave(waves: list[Wave]) -> int | None:
    """Work that waits for its review, or for another ticket, stays open in earlier waves: the
    one people are in is the furthest with something under way."""
    started = [
        w.number
        for w in waves
        if any(t.ticket.status.category is StatusCategory.in_progress for t in w.tickets)
    ]
    left = [w.number for w in waves if w.load.done < w.load.tickets]
    return started[-1] if started else next(iter(left), None)


def place(
    moved: dict[uuid.UUID, int], blockers: dict[uuid.UUID, set[uuid.UUID]]
) -> dict[uuid.UUID, int]:
    """The wave of each ticket of `blockers` (every ticket, with who blocks it). Links that
    go around in a circle are cut where they close, so every ticket gets a wave."""
    waves = dict(moved)

    def wave(tid: uuid.UUID, path: frozenset[uuid.UUID]) -> int:
        if tid not in waves:
            waiting = [wave(b, path | {tid}) for b in blockers[tid] if b not in path | {tid}]
            found = 1 + max(waiting, default=0)
            if path & blockers[tid]:
                return found  # inside a circle: right for this path only
            waves[tid] = found
        return waves[tid]

    for tid in blockers:
        waves[tid] = wave(tid, frozenset())
    return waves


def _add(load: Load, ticket: Ticket) -> None:
    load.tickets += 1
    load.done += is_done(ticket)
    load.hours += float(ticket.estimate_hours or 0)
    if ticket.agent_minutes is None:
        load.without_minutes += 1
        return
    most = ticket.agent_minutes_max or ticket.agent_minutes
    load.minutes = max(load.minutes or 0, ticket.agent_minutes)
    load.minutes_max = max(load.minutes_max or 0, most)


def _total(waves: list[Wave]) -> Load:
    loads = [w.load for w in waves]
    timed = [x for x in loads if x.minutes is not None]
    return Load(
        tickets=sum(x.tickets for x in loads),
        done=sum(x.done for x in loads),
        hours=sum(x.hours for x in loads),
        minutes=sum(x.minutes or 0 for x in timed) if timed else None,
        minutes_max=sum(x.minutes_max or 0 for x in timed) if timed else None,
        without_minutes=sum(x.without_minutes for x in loads),
    )


async def milestone_waves(
    db: AsyncSession, user: User, project: Project, milestone: Milestone
) -> Waves:
    rows = list(
        await db.scalars(
            search.base_query(user)
            .where(Ticket.milestone_id == milestone.id)
            .order_by(Ticket.number)
        )
    )
    by_id = {t.id: t for t in rows}
    blockers: dict[uuid.UUID, set[uuid.UUID]] = {t.id: set() for t in rows}
    links = await db.scalars(
        select(TicketLink)
        .where(
            TicketLink.type == LinkType.blocks,
            TicketLink.source_id.in_(by_id),
            TicketLink.target_id.in_(by_id),
        )
        .order_by(TicketLink.created_at, TicketLink.id)
    )
    keys = {t.id: f"{project.key}-{t.number}" for t in rows}
    arrows: list[Block] = []
    for link in links:
        blockers[link.target_id].add(link.source_id)
        arrows.append(Block(link.id, keys[link.source_id], keys[link.target_id]))
    flows = await ticket_flows.latest(db, by_id)
    placed = place({t.id: t.wave for t in rows if t.wave is not None}, blockers)

    waves: dict[int, Wave] = defaultdict(lambda: Wave(0))
    for t in rows:
        number = placed[t.id]
        wave = waves[number]
        wave.number = number
        _add(wave.load, t)
        before = sorted((by_id[b] for b in blockers[t.id]), key=lambda b: b.number)
        wave.tickets.append(
            WaveTicket(
                ticket=t,
                key=keys[t.id],
                moved=t.wave is not None,
                blocked_by=[keys[b.id] for b in before],
                early=[keys[b.id] for b in before if placed[b.id] >= number],
                flow=flows.get(t.id),
            )
        )
    ordered = [waves[n] for n in sorted(waves)]
    return Waves(current=current_wave(ordered), total=_total(ordered), waves=ordered, links=arrows)
