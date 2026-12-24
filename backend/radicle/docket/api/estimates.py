"""Estimates read with what closed tickets took, and proposed ones (RAD-190, ADR 0069)."""

from decimal import Decimal
from typing import Annotated

from fastapi import APIRouter, Query

from radicle.docket.api.schemas.estimates import (
    CalibratedEstimateOut,
    EstimateDecide,
    EstimateProposalOut,
    EstimatePropose,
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


@router.post(
    "/tickets/{key}/estimate-proposal", response_model=EstimateProposalOut, status_code=201
)
async def propose_estimate(
    key: str, body: EstimatePropose, principal: CurrentPrincipal, db: Db
) -> EstimateProposalOut:
    """Propose another estimate. The ticket keeps its own until a person approves it."""
    found = await estimates.propose(
        db, principal.user, key, hours=body.estimate_hours, reason=body.reason
    )
    return EstimateProposalOut.build(found)


@router.post("/tickets/{key}/estimate-proposal/decide", response_model=EstimateProposalOut)
async def decide_estimate(
    key: str, body: EstimateDecide, principal: CurrentPrincipal, db: Db
) -> EstimateProposalOut:
    """Approve or reject the estimate that waits on a ticket."""
    found = await estimates.decide(db, principal.user, key, approve=body.approve)
    return EstimateProposalOut.build(found)


@router.get("/estimate-proposals", response_model=list[EstimateProposalOut])
async def list_estimate_proposals(principal: CurrentPrincipal, db: Db) -> list[EstimateProposalOut]:
    """Proposed estimates that wait for you, newest first."""
    return [EstimateProposalOut.build(w) for w in await estimates.waiting_for(db, principal.user)]
