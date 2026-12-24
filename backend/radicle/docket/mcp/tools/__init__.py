"""MCP tools. Each one validates input, calls the REST API in-process and trims the result."""

from mcp.server.mcpserver import MCPServer

from radicle.docket.mcp.tools import (
    agents,
    branches,
    bulk,
    bundles,
    context,
    core,
    custom_tours,
    custom_views,
    estimates,
    files,
    flow_runs,
    flows,
    github,
    inbox,
    notebook,
    planning,
    planning_views,
    skill_packs,
    skills,
    sprints,
    tags,
    time,
    views,
    work,
)
from radicle.docket.mcp.tools.common import project_schema

__all__ = ["project_schema", "register"]


def register(server: MCPServer) -> None:
    for module in (
        core,
        context,
        tags,
        files,
        time,
        bulk,
        work,
        planning,
        planning_views,
        estimates,
        sprints,
        inbox,
        agents,
        skills,
        skill_packs,
        bundles,
        flows,
        flow_runs,
        github,
        branches,
        notebook,
        views,
        custom_tours,
        custom_views,
    ):
        module.register(server)
