"""The view chats draw inline for a tool's result (MCP Apps, RAD-177): one page for every
view made of the UI kit's blocks. Each MCP server whose tools point to it serves it."""

from mcp.server.mcpserver import MCPServer

from radicle.platform.services import mcp_apps

VIEW = "ui://radicle/view-blocks"
# MCP Apps: the view a host draws for the result. Older hosts read the flat key.
UI = {"ui": {"resourceUri": VIEW}, "ui/resourceUri": VIEW}


def register(server: MCPServer) -> None:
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
