from typing import Literal

from pydantic import Field

from radicle.docket.db.models import Priority, TicketType
from radicle.docket.services.tag_catalog import TagEntry
from radicle.platform.api.schemas import Input, Output


class TagCatalogEntryOut(Output):
    tag: str
    description: str
    rules: list[str] = Field(description="When a ticket takes the tag")
    checked: list[bool] = Field(
        description="Per rule: Radicle checks it (an RQL condition like estimate_hours <= 4); "
        "the others are for people and agents to judge"
    )
    source: Literal["template", "project"] = Field(
        description="template: it comes from the template and is edited there"
    )
    tickets: int = Field(description="Live tickets with this tag that you can see")


class TagCatalogOut(Output):
    project: str
    template: str | None = Field(description="Template the catalog inherits from, if linked")
    entries: list[TagCatalogEntryOut] = Field(description="The template's and the project's")
    own: list[TagEntry] = Field(description="Only the project's entries, as PUT takes them")


class TagCatalogPut(Input):
    entries: list[TagEntry] = Field(description='[{"tag", "description", "rules"}]')
    mode: Literal["replace", "merge"] = Field(
        default="replace",
        description="replace the project's entries, or merge: same tag updates, new ones add",
    )


class TagDraft(Input):
    """The ticket being written or edited; only what the rules can look at."""

    title: str = Field(default="", max_length=255)
    description_md: str = Field(default="", max_length=200_000)
    type: TicketType | None = None
    priority: Priority | None = None
    area: str | None = None
    estimate_hours: float | None = Field(default=None, ge=0)
    tags: list[str] = Field(default_factory=list, max_length=50)


class TagRuleCheckOut(Output):
    text: str
    checked: bool = Field(description="An RQL condition Radicle evaluates")
    holds: bool | None = Field(description="null: not checked, or the ticket lacks that field")


class TagCheckOut(Output):
    tag: str
    description: str
    suggested: bool = Field(description="It has checked rules and every one holds")
    rules: list[TagRuleCheckOut]


class TagSuggestOut(Output):
    suggested: list[str] = Field(description="Suggested tags the ticket does not have yet")
    tags: list[TagCheckOut] = Field(description="Every catalog tag, in catalog order")
