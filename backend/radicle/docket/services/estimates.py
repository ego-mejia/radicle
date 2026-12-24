"""What closed tickets say about one estimate, and the changes that wait for a person
(RAD-190, ADR 0069). Anyone who can comment proposes; only a person who edits the ticket
decides, and only then does the estimate change."""

from dataclasses import dataclass
from decimal import Decimal

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from radicle.docket.core.permissions import visible_tickets_clause
from radicle.docket.db.models import (
    Area,
    EstimateProposal,
    Project,
    ProposalStatus,
    Status,
    StatusCategory,
    Ticket,
    TicketType,
    User,
    UserKind,
    utcnow,
)
from radicle.docket.services import calibration as cal
from radicle.docket.services import tag_catalog
from radicle.docket.services.access import ProjectAccess, access_for, project_access
from radicle.docket.services.ticket_fields import invalid, normalize_estimate, resolve_area
from radicle.docket.services.tickets import load_ticket, update_ticket
from radicle.platform.errors import Conflict, Forbidden, NotFound

REASON_MAX = 1000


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


@dataclass(frozen=True)
class Waiting:
    key: str
    title: str
    proposal: EstimateProposal


async def propose(
    db: AsyncSession, user: User, key: str, *, hours: Decimal, reason: str
) -> Waiting:
    """A new estimate for an open ticket. It replaces the one that was waiting, if any."""
    access, ticket = await load_ticket(db, user, key, write=True, permission="comment.create")
    name = f"{access.project.key}-{ticket.number}"
    status = await db.get(Status, ticket.status_id)
    if status is not None and status.category is StatusCategory.done:
        raise Conflict(
            f"{name} is closed: its estimate stays as it was, to compare it with what it took.",
            code="ticket_closed",
        )
    to_hours = normalize_estimate(hours)
    if not to_hours:
        raise invalid("estimate_hours", "above 0", "Propose an estimate above 0 hours.")
    if to_hours == ticket.estimate_hours:
        raise Conflict(f"{name} is already at {float(to_hours):g} h.", code="same_estimate")
    reason = reason.strip()
    if not reason or len(reason) > REASON_MAX:
        raise invalid(
            "reason",
            f"1 to {REASON_MAX} characters",
            "Say why, with the closed tickets that show it: a person decides from this.",
        )
    if await _rejected(db, ticket, to_hours):
        raise Conflict(
            f"A person already rejected {float(to_hours):g} h for {name}. Leave it, or propose "
            "another number.",
            code="estimate_already_rejected",
        )
    cases = (await cal.closed(db, user, Ticket.project_id == ticket.project_id)).cases
    minutes, most = (await cal.choose(db, user, cases)).minutes(float(to_hours))
    proposal = await _open(db, ticket)
    if proposal is None:
        proposal = EstimateProposal(ticket_id=ticket.id)
        db.add(proposal)
    proposal.from_hours, proposal.to_hours = ticket.estimate_hours, to_hours
    proposal.agent_minutes, proposal.agent_minutes_max = minutes, most
    proposal.reason = reason
    proposal.proposed_by_id, proposal.created_at = user.id, utcnow()
    await db.flush()
    await db.refresh(proposal, ["proposed_by"])
    return Waiting(name, ticket.title, proposal)


async def _open(db: AsyncSession, ticket: Ticket) -> EstimateProposal | None:
    found: EstimateProposal | None = await db.scalar(
        select(EstimateProposal).where(
            EstimateProposal.ticket_id == ticket.id,
            EstimateProposal.status == ProposalStatus.proposed,
        )
    )
    return found


async def _rejected(db: AsyncSession, ticket: Ticket, hours: Decimal) -> bool:
    return bool(
        await db.scalar(
            select(EstimateProposal.id)
            .where(
                EstimateProposal.ticket_id == ticket.id,
                EstimateProposal.status == ProposalStatus.rejected,
                EstimateProposal.from_hours.is_not_distinct_from(ticket.estimate_hours),
                EstimateProposal.to_hours == hours,
            )
            .limit(1)
        )
    )


async def waiting_for(db: AsyncSession, user: User) -> list[Waiting]:
    """Proposed estimates this person can decide, newest first. One leaves the list when its
    ticket closes or someone changes the estimate first."""
    if user.kind is not UserKind.human:
        return []
    rows = await db.execute(
        select(EstimateProposal, Ticket, Project)
        .join(Ticket, Ticket.id == EstimateProposal.ticket_id)
        .join(Project, Project.id == Ticket.project_id)
        .join(Status, Status.id == Ticket.status_id)
        .where(
            EstimateProposal.status == ProposalStatus.proposed,
            EstimateProposal.from_hours.is_not_distinct_from(Ticket.estimate_hours),
            Status.category != StatusCategory.done,
            Ticket.deleted_at.is_(None),
            visible_tickets_clause(user),
        )
        .order_by(EstimateProposal.created_at.desc(), EstimateProposal.id)
    )
    out: list[Waiting] = []
    can: dict[object, bool] = {}
    for proposal, ticket, project in rows.all():
        if project.id not in can:
            can[project.id] = await _edits(db, user, project)
        if can[project.id]:
            out.append(Waiting(f"{project.key}-{ticket.number}", ticket.title, proposal))
    return out


async def _edits(db: AsyncSession, user: User, project: Project) -> bool:
    try:
        await access_for(db, user, project, write=True, permission="ticket.edit")
    except (Forbidden, NotFound, Conflict):
        return False
    return True


async def decide(db: AsyncSession, user: User, key: str, *, approve: bool) -> Waiting:
    """Approve or reject the proposal that waits on a ticket. Approving sets the estimate and
    the minutes with agents, as an edit by who approves."""
    access, ticket = await load_ticket(db, user, key, write=True, permission="ticket.edit")
    name = f"{access.project.key}-{ticket.number}"
    if user.kind is not UserKind.human:
        raise Forbidden(
            "Only a person decides on a proposed estimate.", code="estimate_decision_forbidden"
        )
    proposal = await _open(db, ticket)
    if proposal is None:
        raise NotFound(f"No proposed estimate waits on {name}.", code="estimate_proposal_not_found")
    if approve:
        if proposal.from_hours != ticket.estimate_hours:
            raise Conflict(
                f"The estimate of {name} changed after this was proposed. Reject it, or ask for "
                "a new one.",
                code="estimate_changed",
            )
        await _apply(db, access, ticket, proposal)
    proposal.status = ProposalStatus.approved if approve else ProposalStatus.rejected
    proposal.decided_by_id, proposal.decided_at = user.id, utcnow()
    await db.flush()
    return Waiting(name, ticket.title, proposal)


async def _apply(
    db: AsyncSession, access: ProjectAccess, ticket: Ticket, proposal: EstimateProposal
) -> None:
    changes = {
        "estimate_hours": proposal.to_hours,
        "agent_minutes": proposal.agent_minutes,
        "agent_minutes_max": proposal.agent_minutes_max,
    }
    await update_ticket(db, access, ticket, changes, expected_version=None)


__all__ = [
    "Reading",
    "Waiting",
    "decide",
    "propose",
    "read",
    "read_new",
    "read_ticket",
    "waiting_for",
]
