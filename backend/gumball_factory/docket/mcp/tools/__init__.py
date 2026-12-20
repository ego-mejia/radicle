"""MCP tools. Each one validates input, calls the REST API in-process and trims the result."""

from mcp.server.mcpserver import MCPServer

from gumball_factory.docket.mcp.tools import (
    agents,
    bulk,
    core,
    files,
    inbox,
    planning,
    skills,
    sprints,
    time,
    work,
)
from gumball_factory.docket.mcp.tools.common import project_schema

__all__ = ["project_schema", "register"]


def register(server: MCPServer) -> None:
    for module in (core, files, time, bulk, work, planning, sprints, inbox, agents, skills):
        module.register(server)
