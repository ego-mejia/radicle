"""What closed tickets say about one estimate (RAD-190, ADR 0069)."""

from dataclasses import dataclass
from decimal import Decimal

from sqlalchemy.ext.asyncio import AsyncSession

from radicle.docket.db.models import (
    Area,
    Project,
    Ticket,
    TicketType,
    User,
)
from radicle.docket.services import calibration as cal
from radicle.docket.services import tag_catalog
from radicle.docket.services.access import project_access
from radicle.docket.services.ticket_fields import invalid, normalize_estimate, resolve_area
from radicle.docket.services.tickets import load_ticket


@dataclass(frozen=True)
class Reading:
    """An estimate read with what closed tickets took."""

    project: str
    hours: float
    minutes: int  # with agents, the likely time
    minutes_max: int  # and the one nine of ten stay under
    calibration: cal.Calibration
    group: cal.Group | None  # closed tickets like it
    suggested_hours: Decimal | None


async def _read(
    db: AsyncSession,
    user: User,
    project: Project,
    hours: Decimal | None,
    *,
    area: str | None,
    type: str,
    tags: list[str],
) -> Reading:
    if not hours:
        raise invalid(
            "estimate_hours",
            "required",
            "There is no estimate to read. Set estimate_hours on the ticket, or send hours.",
        )
    cases = (await cal.closed(db, user, Ticket.project_id == project.id)).cases
    used = await cal.choose(db, user, cases)
    # Only catalog tags say what kind of work it is; the rest are labels like a wave's.
    known = {e.tag for e in (await tag_catalog.catalog(db, project)).entries}
    group = cal.similar(cases, used, area=area, type=type, tags=known.intersection(tags))
    value = float(hours)
    return Reading(
        project.key, value, *used.minutes(value), used, group, cal.suggested_hours(value, group)
    )


async def read_ticket(db: AsyncSession, user: User, ticket: Ticket, project: Project) -> Reading:
    area = await db.get(Area, ticket.area_id) if ticket.area_id else None
    return await _read(
        db,
        user,
        project,
        ticket.estimate_hours,
        area=area.name if area else None,
        type=ticket.type.value,
        tags=list(ticket.tags),
    )


async def read(db: AsyncSession, user: User, key: str) -> Reading:
    """The ticket's estimate, read with what closed tickets of its project took."""
    access, ticket = await load_ticket(db, user, key)
    return await read_ticket(db, user, ticket, access.project)


async def read_new(
    db: AsyncSession,
    user: User,
    project: str,
    *,
    hours: Decimal,
    area: str | None = None,
    type: TicketType = TicketType.task,
    tags: list[str] | None = None,
) -> Reading:
    """The same for a ticket that does not exist yet."""
    access = await project_access(db, user, project)
    found = await resolve_area(db, access.project, area) if area else None
    return await _read(
        db,
        user,
        access.project,
        normalize_estimate(hours),
        area=found.name if found else None,
        type=type.value,
        tags=tags or [],
    )


__all__ = [
    "Reading",
    "read",
    "read_new",
    "read_ticket",
]
