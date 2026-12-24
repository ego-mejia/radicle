"""The UI block kit for views in the chat (RAD-177): which blocks there are, each with its
JSON Schema and an example. A view is made only of these blocks, sent as data. Hosts that
draw MCP Apps show the tool's result as the kit's catalog, inline in the chat."""

import json
from typing import Annotated, Any, Literal

from mcp.server.mcpserver import Context, MCPServer
from pydantic import Field

from radicle.platform.mcp.api import api
from radicle.platform.services import mcp_apps, view_blocks

GroupArg = Annotated[
    Literal["numbers", "charts", "lists", "flows", "actions"] | None,
    Field(description="Only this group"),
]
BlockArg = Annotated[str | None, Field(description="Only this block, e.g. tiles or pipeline")]
ProjectArg = Annotated[
    str | None,
    Field(description="A project's key: the blocks come with its data and a prompt for each"),
]
LangArg = Annotated[Literal["en", "es"], Field(description="Language of the examples")]
VIEW = "ui://radicle/view-blocks"
# MCP Apps: the view a host draws for the result. Older hosts read the flat key.
UI = {"ui": {"resourceUri": VIEW}, "ui/resourceUri": VIEW}


def register(server: MCPServer) -> None:
    @server.tool(meta=UI)
    async def list_view_blocks(
        ctx: Context,
        group: GroupArg = None,
        block: BlockArg = None,
        project: ProjectArg = None,
        lang: LangArg = "en",
    ) -> dict[str, Any]:
        """The 15 blocks of Radicle's UI kit, the same ones Docs pages use: id, group, what
        it shows, its JSON Schema and an example. Build a view only from these blocks, as
        data that passes the schema; never send HTML or code. With a project, each block
        comes drawn with its data, the tool that makes it and a prompt to ask for it."""
        params = {k: v for k, v in {"group": group, "block": block, "lang": lang}.items() if v}
        async with api(ctx) as client:
            path = f"/projects/{project}/view-blocks" if project else "/view-blocks"
            out: dict[str, Any] = await client.call("GET", path, params=params)
        return out

    @server.resource(
        "radicle://view-blocks/schemas",
        name="view-blocks-schemas",
        title="UI block kit schemas",
        description="The JSON Schema of each block of the UI kit, by block id",
        mime_type="application/json",
    )
    def schemas() -> str:
        found = {b["id"]: b["schema"] for b in view_blocks.catalog()}
        return json.dumps(found, ensure_ascii=False, indent=1)

    @server.resource(
        VIEW,
        name="view-blocks-view",
        title="UI block kit",
        description="Drawn inline in the chat: the kit's catalog for list_view_blocks, and "
        "views made of its blocks, like get_notebook_summary's",
        mime_type=mcp_apps.MIME,
        meta={"ui": {"prefersBorder": True}},
    )
    def view_blocks_view() -> str:
        return mcp_apps.page("view-blocks")
