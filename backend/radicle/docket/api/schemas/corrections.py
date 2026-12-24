"""What people rewrote of what an agent wrote (ADR 0078)."""

from typing import Literal

from pydantic import Field

from radicle.docket.db.models import SkillStatus
from radicle.platform.api.schemas import Output, UtcDatetime


class CorrectionRewrite(Output):
    before: str
    after: str
    sentence: str


class CorrectionUse(Output):
    skill: str
    version: int
    status: SkillStatus


class CorrectionOut(Output):
    id: str
    kind: Literal["ticket", "page", "review"]
    title: str
    key: str | None
    link: str
    by: str
    at: UtcDatetime
    rewrites: list[CorrectionRewrite]
    said: str | None
    used_in: list[CorrectionUse]
    left_out: bool = Field(description="Read for a skill version, and it left no rule")


class CorrectionEstimate(Output):
    """What it costs the agent of whoever asks. Approximate."""

    minutes: int
    minutes_max: int
    tokens: int
    tokens_max: int


class CorrectionList(Output):
    total: int  # all the ones that match, also past the limit
    items: list[CorrectionOut]
    estimate: CorrectionEstimate
