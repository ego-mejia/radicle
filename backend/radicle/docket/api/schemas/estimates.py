from decimal import Decimal
from typing import Literal

from pydantic import Field

from radicle.docket.services.estimates import Reading, Waiting
from radicle.platform.api.schemas import Input, Output, UtcDatetime


class SimilarOut(Output):
    """Closed tickets like this one."""

    by: Literal["area", "type", "tag"]
    name: str
    tickets: int
    times_normal: float = Field(description="1.4: they took 1.4 times what is normal here")


class CalibratedEstimateOut(Output):
    project: str
    estimate_hours: float
    agent_minutes: int = Field(description="The likely time with agents (P50)")
    agent_minutes_max: int = Field(description="Nine of ten tickets stay under it (P90)")
    source: Literal["project", "instance", "starting"] = Field(
        description="Whose closed tickets it comes from: the project's, every project you see, "
        "or Radicle's starting point"
    )
    tickets: int = Field(description="How many closed tickets it comes from")
    similar: SimilarOut | None
    suggested_hours: float | None = Field(
        description="The estimate to propose; null when the current one is fine"
    )

    @classmethod
    def build(cls, r: Reading) -> "CalibratedEstimateOut":
        g = r.group
        return cls(
            project=r.project,
            estimate_hours=r.hours,
            agent_minutes=r.minutes,
            agent_minutes_max=r.minutes_max,
            source=r.calibration.source,
            tickets=r.calibration.cases,
            similar=SimilarOut.model_validate(
                {
                    "by": g.by,
                    "name": g.name,
                    "tickets": g.cases,
                    "times_normal": round(g.factor, 2),
                }
            )
            if g
            else None,
            suggested_hours=float(r.suggested_hours) if r.suggested_hours is not None else None,
        )


class EstimatePropose(Input):
    estimate_hours: Decimal = Field(gt=0, description="The new estimate, in hours of hand work")
    reason: str = Field(
        min_length=1, max_length=1000, description="Why, with the closed tickets that show it"
    )


class EstimateDecide(Input):
    approve: bool


class EstimateProposalOut(Output):
    ticket: str
    title: str
    from_hours: float | None
    to_hours: float
    agent_minutes: int
    agent_minutes_max: int
    reason: str
    status: Literal["proposed", "approved", "rejected"]
    proposed_by: str | None
    created_at: UtcDatetime

    @classmethod
    def build(cls, w: Waiting) -> "EstimateProposalOut":
        p = w.proposal
        return cls(
            ticket=w.key,
            title=w.title,
            from_hours=float(p.from_hours) if p.from_hours is not None else None,
            to_hours=float(p.to_hours),
            agent_minutes=p.agent_minutes,
            agent_minutes_max=p.agent_minutes_max,
            reason=p.reason,
            status=p.status.value,
            proposed_by=p.proposed_by.handle if p.proposed_by else None,
            created_at=p.created_at,
        )
