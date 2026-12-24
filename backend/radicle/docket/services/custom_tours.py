"""Tours someone made for the Help page (RAD-211, ADR 0082), almost always their Claude over
MCP: Radi plays them on the real screen like his own.

A tour is only instructions. It points at parts of the screen from a fixed list and never
presses what saves or deletes, so sharing one never shares data or permissions."""

import uuid
from dataclasses import asdict, dataclass
from typing import Any

from sqlalchemy import func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from radicle.docket.db.models import CustomTour, User, UserKind
from radicle.docket.services.assistant import tours
from radicle.docket.services.assistant.tours import Step
from radicle.platform.db.models import utcnow
from radicle.platform.errors import Forbidden, NotFound, ValidationFailed

MAX_TITLE = 80
MAX_DESCRIPTION = 300
MAX_TOURS = 100


@dataclass(frozen=True)
class Draft:
    title: str
    description: str
    steps: list[Step]


def _invalid(field: str, message: str) -> ValidationFailed:
    return ValidationFailed(
        message, code="invalid_tour", errors=[{"field": field, "message": "invalid"}]
    )


def draft(title: str, steps: Any, description: str = "") -> Draft:
    """A tour with everything checked: its texts and that every step can be played."""
    name, about = " ".join(title.split()), " ".join(description.split())
    if not 1 <= len(name) <= MAX_TITLE:
        raise _invalid("title", f"Give the tour a title of up to {MAX_TITLE} characters.")
    if len(about) > MAX_DESCRIPTION:
        raise _invalid("description", f"Keep the description under {MAX_DESCRIPTION} characters.")
    return Draft(name, about, tours.parse(steps))


def steps_of(tour: CustomTour) -> list[Step]:
    """Without the ones that point at something this version of Radicle no longer has."""
    return tours.clean(tour.steps)


def can_change(user: User, tour: CustomTour) -> bool:
    """Its owner; and an instance admin once everyone sees it, also the ones agents make."""
    return tour.owner_id == user.id or (tour.shared and user.is_instance_admin)


async def list_tours(db: AsyncSession, user: User) -> list[CustomTour]:
    """The ones someone made and the ones for everyone, by title."""
    found = await db.scalars(
        select(CustomTour)
        .where(or_(CustomTour.owner_id == user.id, CustomTour.shared))
        .order_by(func.lower(CustomTour.title), CustomTour.created_at)
    )
    return list(found)


async def get(db: AsyncSession, user: User, tour_id: uuid.UUID) -> CustomTour:
    tour = await db.get(CustomTour, tour_id)
    if tour is None or not (tour.shared or tour.owner_id == user.id):
        raise NotFound("That tour doesn't exist or isn't shared with you.", code="tour_not_found")
    return tour


async def _mine(db: AsyncSession, user: User, tour_id: uuid.UUID) -> CustomTour:
    tour = await get(db, user, tour_id)
    if not can_change(user, tour):
        raise Forbidden(f"Only {tour.owner.display_name}, who made this tour, can change it.")
    return tour


async def create(
    db: AsyncSession, user: User, d: Draft, *, shared: bool | None = None
) -> CustomTour:
    """Only its owner sees it unless it is shared. An agent's is for people, so without saying
    otherwise everyone sees it."""
    mine = select(func.count()).where(CustomTour.owner_id == user.id)
    if (await db.scalar(mine) or 0) >= MAX_TOURS:
        raise _invalid("title", f"You have {MAX_TOURS} tours. Delete one first.")
    tour = CustomTour(
        owner_id=user.id, shared=user.kind is UserKind.agent if shared is None else shared
    )
    _write(tour, d)
    db.add(tour)
    await db.flush()
    await db.refresh(tour, ["owner"])
    return tour


def _write(tour: CustomTour, d: Draft) -> None:
    tour.title, tour.description = d.title, d.description
    tour.steps = [asdict(step) for step in d.steps]


async def update(
    db: AsyncSession, user: User, tour_id: uuid.UUID, changes: dict[str, Any]
) -> CustomTour:
    """`changes` has only what changes: title, description, steps or shared."""
    tour = await _mine(db, user, tour_id)
    if texts := {k: changes[k] for k in ("title", "description", "steps") if k in changes}:
        now: dict[str, Any] = {k: getattr(tour, k) for k in ("title", "description", "steps")}
        _write(tour, draft(**(now | texts)))
    if "shared" in changes:
        tour.shared = bool(changes["shared"])
    tour.updated_at = utcnow()
    await db.flush()
    return tour


async def delete(db: AsyncSession, user: User, tour_id: uuid.UUID) -> None:
    await db.delete(await _mine(db, user, tour_id))
    await db.flush()
