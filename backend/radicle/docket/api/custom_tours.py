"""Tours someone made for the Help page (RAD-211, ADR 0082): Radi plays them on the real
screen, step by step."""

import uuid

from fastapi import APIRouter, Response

from radicle.docket.api.planning_table import person_out
from radicle.docket.api.schemas.custom_tours import (
    CustomTourIn,
    CustomTourOut,
    CustomTourPatch,
    CustomToursOut,
    TourTargetOut,
    TourTargetsOut,
)
from radicle.docket.db.models import CustomTour, User
from radicle.docket.services import custom_tours
from radicle.docket.services.assistant import tours
from radicle.platform.api.deps import CurrentPrincipal, Db

router = APIRouter(tags=["assistant"])


def _out(tour: CustomTour, user: User) -> CustomTourOut:
    return CustomTourOut.build(tour, user, person_out(tour.owner))


@router.get("/assistant/tour-targets", response_model=TourTargetsOut)
async def list_tour_targets(_: CurrentPrincipal) -> TourTargetsOut:
    """The parts of the screen a tour can point at. Nothing outside this list exists for one."""
    return TourTargetsOut(
        items=[
            TourTargetOut(
                target=name,
                about=t.about,
                page=t.page,
                can_click=not t.submit,
                after=tours.opener(name),
            )
            for name, t in tours.TARGETS.items()
        ]
    )


@router.get("/assistant/tours", response_model=CustomToursOut)
async def list_custom_tours(principal: CurrentPrincipal, db: Db) -> CustomToursOut:
    """The tours you made and the ones shared with everyone."""
    found = await custom_tours.list_tours(db, principal.user)
    return CustomToursOut(items=[_out(t, principal.user) for t in found])


@router.post("/assistant/tours", response_model=CustomTourOut, status_code=201)
async def create_custom_tour(
    body: CustomTourIn, principal: CurrentPrincipal, db: Db
) -> CustomTourOut:
    """Save a tour. A step that can't be played says why and what exists instead."""
    d = custom_tours.draft(body.title, body.steps, body.description)
    tour = await custom_tours.create(db, principal.user, d, shared=body.shared)
    return _out(tour, principal.user)


@router.get("/assistant/tours/{tour_id}", response_model=CustomTourOut)
async def get_custom_tour(tour_id: uuid.UUID, principal: CurrentPrincipal, db: Db) -> CustomTourOut:
    return _out(await custom_tours.get(db, principal.user, tour_id), principal.user)


@router.patch("/assistant/tours/{tour_id}", response_model=CustomTourOut)
async def update_custom_tour(
    tour_id: uuid.UUID, body: CustomTourPatch, principal: CurrentPrincipal, db: Db
) -> CustomTourOut:
    """Its owner changes it, or an instance admin when everyone sees it."""
    changes = body.model_dump(exclude_unset=True, exclude_none=True)
    return _out(await custom_tours.update(db, principal.user, tour_id, changes), principal.user)


@router.delete("/assistant/tours/{tour_id}", status_code=204)
async def delete_custom_tour(tour_id: uuid.UUID, principal: CurrentPrincipal, db: Db) -> Response:
    await custom_tours.delete(db, principal.user, tour_id)
    return Response(status_code=204)
