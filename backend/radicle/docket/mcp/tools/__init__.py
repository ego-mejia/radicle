"""MCP tools. Each one validates input, calls the REST API in-process and trims the result."""

from mcp.server.mcpserver import MCPServer

from radicle.docket.mcp.tools import (
    agents,
    bulk,
    context,
    core,
    files,
    inbox,
    planning,
    skills,
    sprints,
    time,
    work,
)
from radicle.docket.mcp.tools.common import project_schema

__all__ = ["project_schema", "register"]


def register(server: MCPServer) -> None:
    for module in (
        core,
        context,
        files,
        time,
        bulk,
        work,
        planning,
        sprints,
        inbox,
        agents,
        skills,
    ):
        module.register(server)
