"""MCP tools. Each one validates input, calls the REST API in-process and trims the result."""

from mcp.server.mcpserver import MCPServer

from radicle.docket.mcp.tools import (
    agents,
    bulk,
    core,
    files,
    flows,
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
    for module in (core, files, time, bulk, work, planning, sprints, inbox, agents, skills, flows):
        module.register(server)
