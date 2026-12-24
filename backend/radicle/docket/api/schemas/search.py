from pydantic import Field

from radicle.docket.api.schemas.tickets import TicketSummary
from radicle.platform.api.schemas import Output


class SearchWarningOut(Output):
    code: str
    message: str
    position: int


class SearchPage(Output):
    items: list[TicketSummary]
    total: int
    next_cursor: str | None = None
    warnings: list[SearchWarningOut] = Field(default_factory=list)


class FieldInfo(Output):
    name: str
    type: str
    operators: list[str]
    supports_in: bool
    supports_empty: bool
    description: str
    values: list[str] = Field(default_factory=list)


class ProjectValues(Output):
    project: str
    statuses: list[str]
    areas: list[str]
    milestones: list[str]
    handles: list[str]
    tags: list[str] = Field(description="The tag catalog's, then the most used")
    tag_descriptions: dict[str, str] = Field(
        default_factory=dict, description="What each catalog tag means, by tag"
    )
    custom_fields: list[FieldInfo] = Field(
        default_factory=list, description="cf.<key> fields of the project"
    )


class SearchFields(Output):
    fields: list[FieldInfo]
    sort_fields: list[str]
    functions: list[str]
    keywords: list[str]
    values: ProjectValues | None = None
