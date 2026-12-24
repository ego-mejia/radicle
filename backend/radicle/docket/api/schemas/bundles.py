from dataclasses import asdict
from typing import Literal

from radicle.docket.services.bundle_import import Plan
from radicle.platform.api.schemas import Output


class BundleItemOut(Output):
    kind: Literal["agent", "prompt", "skill", "view", "tour"]
    ref: str
    name: str
    action: Literal["create", "update", "unchanged"]
    version: int | None
    new_tasks: int
    new_cases: int


class BundleWarningOut(Output):
    code: str
    items: list[str]


class BundlePlanOut(Output):
    """What a .radicle file brings and what importing it creates, updates or leaves as is."""

    kind: Literal["agent", "prompt", "skill", "view", "tour"]
    name: str
    version: int | None
    radicle_version: str | None
    exported_at: str | None
    files: list[str]
    imported: bool
    items: list[BundleItemOut]
    warnings: list[BundleWarningOut]

    @classmethod
    def build(cls, plan: Plan) -> "BundlePlanOut":
        return cls.model_validate(asdict(plan))
