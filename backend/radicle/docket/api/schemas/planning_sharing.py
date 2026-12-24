from pydantic import Field

from radicle.platform.api.schemas import Input


class PlanShareIn(Input):
    name: str = Field(description="A handle or a group name")
    can_edit: bool = False


class PlanSharesIn(Input):
    """Everyone who sees the view: whoever isn't here stops seeing it."""

    people: list[PlanShareIn] = Field(default_factory=list)
    groups: list[PlanShareIn] = Field(default_factory=list)
