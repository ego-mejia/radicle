"""Schemas of the UI kit drawn with a project's data (RAD-202)."""

from typing import Any

from pydantic import Field

from radicle.platform.api.schemas import Output


class ProjectBlockOut(Output):
    id: str = Field(description="tiles, bars, line, barlist, table, list, timeline, ...")
    group: str = Field(description="numbers, charts, lists, flows or actions")
    description: str
    schema_: dict[str, Any] = Field(alias="schema", description="JSON Schema of its data")
    example: dict[str, Any] = Field(description="The block with this project's data")
    live: bool = Field(
        description="False when the project has nothing to draw it with: `example` is the kit's"
    )
    tool: str = Field(description="The MCP tool that draws it in the chat")
    prompt: str = Field(description="What to ask your agent to get it")


class ProjectBlocksOut(Output):
    project: str = Field(description="Its key")
    groups: list[str]
    items: list[ProjectBlockOut]
