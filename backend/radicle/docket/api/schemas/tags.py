from typing import Literal

from pydantic import Field

from radicle.docket.services.tag_catalog import TagEntry
from radicle.platform.api.schemas import Input, Output


class TagCatalogEntryOut(Output):
    tag: str
    description: str
    rules: list[str] = Field(description="When a ticket takes the tag")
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
