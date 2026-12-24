"""The UI block kit (RAD-177): its blocks, schemas and examples, for agents and for the
catalog page. Anyone signed in can read it; the kit holds no data of the instance."""

from typing import Any, Literal

from fastapi import APIRouter, Query
from pydantic import Field

from radicle.platform.api.deps import CurrentPrincipal
from radicle.platform.api.schemas import Output
from radicle.platform.services import view_blocks

router = APIRouter(tags=["view-blocks"])


class ViewBlockOut(Output):
    id: str = Field(description="tiles, bars, line, barlist, table, list, timeline, ...")
    group: str = Field(description="numbers, charts, lists, flows or actions")
    description: str
    schema_: dict[str, Any] = Field(alias="schema", description="JSON Schema of its data")
    example: dict[str, Any] = Field(description="Data that passes the schema")


class ViewBlocksOut(Output):
    groups: list[str]
    items: list[ViewBlockOut]


@router.get("/view-blocks", response_model=ViewBlocksOut, response_model_by_alias=True)
async def list_view_blocks(
    _: CurrentPrincipal,
    group: str | None = Query(default=None, description="Only this group"),
    block: str | None = Query(default=None, description="Only this block"),
    lang: Literal["en", "es"] = Query(default="en", description="Language of the examples"),
) -> ViewBlocksOut:
    """The blocks views and Docs pages are made of, each with its JSON Schema and an example.
    Send a block only as data that passes its schema; there is no HTML or code."""
    items = [ViewBlockOut.model_validate(b) for b in view_blocks.catalog(group, block, lang)]
    return ViewBlocksOut(groups=list(view_blocks.GROUPS), items=items)
