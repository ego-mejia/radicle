"""Several tickets at once, from a plan (RAD-199, ADR 0074). The plan is a list in order, and
each ticket says if it goes at the same time as the one before. The ones that go together
are blocked by the ones before them, so the waves of the milestone come out of the links."""

from collections.abc import Sequence
from dataclasses import dataclass, field
from decimal import Decimal

from sqlalchemy.ext.asyncio import AsyncSession

from radicle.docket.db.models import LinkType, Milestone, Ticket, TicketType
from radicle.docket.services import estimate_comment, relations, tickets
from radicle.docket.services import ticket_fields as fields
from radicle.docket.services.access import ProjectAccess, access_for
from radicle.docket.services.tickets import NewTicket
from radicle.platform.errors import ProblemError, ValidationFailed

MAX_TICKETS = 50


@dataclass(frozen=True)
class PlanRow:
    title: str
    type: TicketType = TicketType.task
    description_md: str = ""
    area: str | None = None
    estimate_hours: float | Decimal | None = None
    agent_minutes: int | None = None
    agent_minutes_max: int | None = None
    tags: list[str] = field(default_factory=list)
    parallel: bool = False  # at the same time as the one before


def groups(rows: Sequence[PlanRow]) -> list[list[int]]:
    """The rows that go together, in order. The first one always starts a group."""
    found: list[list[int]] = []
    for i, row in enumerate(rows):
        if row.parallel and found:
            found[-1].append(i)
        else:
            found.append([i])
    return found


def _check(rows: Sequence[PlanRow]) -> None:
    if not 1 <= len(rows) <= MAX_TICKETS:
        raise ValidationFailed(
            f"A plan has from 1 to {MAX_TICKETS} tickets, and this one has {len(rows)}.",
            errors=[{"field": "tickets", "message": f"1 to {MAX_TICKETS}"}],
        )
    for i, row in enumerate(rows):
        if row.type is TicketType.draft:
            raise ValidationFailed(
                f"Ticket {i + 1} is a draft: a plan makes tasks and bugs. Ideas go to the inbox "
                "with create_ticket.",
                errors=[{"field": f"tickets.{i}.type", "message": "task or bug"}],
            )


async def create(
    db: AsyncSession,
    access: ProjectAccess,
    milestone: Milestone,
    rows: Sequence[PlanRow],
    *,
    first_wave: int | None = None,
) -> list[Ticket]:
    """All of them or none. `first_wave` is where the first ones go, when the milestone
    already has waves; the rest follow them by their links."""
    _check(rows)
    fields.check_wave(first_wave, milestone.id)
    if len(groups(rows)) > 1:  # it links them, so it takes the permission to do it
        await access_for(db, access.user, access.project, write=True, permission="link.manage")
    made: list[Ticket] = []
    before: list[Ticket] = []
    for n, group in enumerate(groups(rows)):
        now: list[Ticket] = []
        for i in group:
            data = _ticket(rows[i], milestone, first_wave if n == 0 else None)
            try:
                ticket = await tickets.create_ticket(db, access, data)
            except ProblemError as exc:
                raise _in_row(exc, i, rows[i].title) from exc
            key = f"{access.project.key}-{ticket.number}"
            for blocker in before:
                await relations.add_link(db, access, blocker, LinkType.blocks, key)
            now.append(ticket)
        made += now
        before = now
    for ticket in made:
        await estimate_comment.on_create(db, access.project, ticket)
    return made


def _ticket(row: PlanRow, milestone: Milestone, wave: int | None) -> NewTicket:
    return NewTicket(
        type=row.type,
        title=row.title,
        description_md=row.description_md,
        area=row.area,
        milestone=milestone.name,
        estimate_hours=row.estimate_hours,
        agent_minutes=row.agent_minutes,
        agent_minutes_max=row.agent_minutes_max,
        wave=wave,
        tags=row.tags,
    )


def _in_row(exc: ProblemError, i: int, title: str) -> ProblemError:
    """The same error, saying which ticket of the plan has it."""
    name = f" ({title.strip()[:60]})" if title.strip() else ""
    return ProblemError(
        f"Ticket {i + 1} of the plan{name}: {exc.detail}",
        status=exc.status,
        code=exc.code,
        errors=[{**e, "field": f"tickets.{i}.{e.get('field', '')}"} for e in exc.errors],
        extra=exc.extra,
    )
