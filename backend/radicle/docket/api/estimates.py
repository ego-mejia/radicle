"""Estimates read with what closed tickets took (RAD-190, ADR 0069)."""

from decimal import Decimal
from typing import Annotated

from fastapi import APIRouter, Query

from radicle.docket.api.schemas.estimates import (
    CalibratedEstimateOut,
)
from radicle.docket.db.models import TicketType
from radicle.docket.services import estimates
from radicle.platform.api.deps import CurrentPrincipal, Db

router = APIRouter(tags=["estimates"])


@router.get("/tickets/{key}/calibrated-estimate", response_model=CalibratedEstimateOut)
async def ticket_calibrated_estimate(
    key: str, principal: CurrentPrincipal, db: Db
) -> CalibratedEstimateOut:
    """The ticket's estimate in minutes with agents, from what closed tickets took."""
    return CalibratedEstimateOut.build(await estimates.read(db, principal.user, key))


@router.get("/projects/{key}/calibrated-estimate", response_model=CalibratedEstimateOut)
async def calibrated_estimate(
    key: str,
    principal: CurrentPrincipal,
    db: Db,
    hours: Annotated[Decimal, Query(gt=0, description="The estimate, in hours of hand work")],
    area: str | None = None,
    type: TicketType = TicketType.task,
    tag: Annotated[list[str] | None, Query()] = None,
) -> CalibratedEstimateOut:
    """The same for a ticket that does not exist yet."""
    reading = await estimates.read_new(
        db, principal.user, key, hours=hours, area=area, type=type, tags=tag
    )
    return CalibratedEstimateOut.build(reading)
