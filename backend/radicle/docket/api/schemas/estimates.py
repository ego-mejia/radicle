from typing import Literal

from pydantic import Field

from radicle.docket.services.estimates import Reading
from radicle.platform.api.schemas import Output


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
