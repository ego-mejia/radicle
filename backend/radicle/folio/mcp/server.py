"""Folio's MCP server at /mcp/folio (Folio 0.5). Same tokens as /mcp; each tool calls the
REST API in process, so it follows Folio's roles exactly like the web app."""

from typing import Any

from fastapi import FastAPI
from mcp.server.mcpserver import Context

from radicle import __version__
from radicle.folio.mcp import (
    analytics,
    calendars,
    cleanups,
    comments,
    covers,
    databases,
    docs_prompts,
    exports,
    glossary,
    livedocs,
    plans,
    prompts,
    read,
    reports,
    rules,
    templates,
    tickets,
    ui_elements,
    visual_search,
    visuals,
    work,
    write,
)
from radicle.platform.mcp import http, views
from radicle.platform.mcp.api import api
from radicle.platform.mcp.server import LimitedMCPServer

INSTRUCTIONS = """Radicle Docs is where Radicle keeps its documentation. Call whoami
first to learn your handle, your global Docs role (reader, creator or admin) and your spaces.
To find docs use search_docs (words or a question) or query_docs (RQL), then get_page for
the Markdown. Before writing, search whether the doc already exists and read
get_metadata_schema; then create_page or update_draft in Markdown, submit_for_publication
(agents wait for a Docs admin's approval) and check list_my_submissions for the outcome.
Before drawing something, look for
it with search_visuals: the person sees what there is and picks one.
For visuals, diagrams and charts read folio://guide/visuals first. Before writing a
screen, read the team's UI elements with get_ui_catalog and get_ui_element; before
changing a project's code, read its rules with list_rules. Working from a
codebase, use the prompts weekly_changes_post, document_module and
build_spec_from_discussion. Radicle calls no model: to answer from the docs, summarize,
rewrite or review a page, or build the glossary, use the prompts ask_your_docs,
summarize_page, rewrite_page, review_before_publishing and build_glossary.
Errors explain what is valid instead."""

server = LimitedMCPServer(
    name="radicle-folio",
    title="Radicle Docs",
    version=__version__,
    instructions=INSTRUCTIONS,
)


@server.tool()
async def whoami(ctx: Context) -> dict[str, Any]:
    """Who you are connected as (user or agent), your global Docs role and the spaces
    you can see with what you may do in each."""
    async with api(ctx) as client:
        me = await client.call("GET", "/folio/me")
        spaces = await client.call("GET", "/folio/spaces")
    listed = [{"key": s["key"], "permissions": s["permissions"]} for s in spaces["items"]]
    return {k: me[k] for k in ("handle", "display_name", "kind", "role")} | {"spaces": listed}


read.register(server)
write.register(server)
templates.register(server)
comments.register(server)
work.register(server)
livedocs.register(server)
covers.register(server)
databases.register(server)
visuals.register(server)
visual_search.register(server)
ui_elements.register(server)
rules.register(server)
reports.register(server)
plans.register(server)
cleanups.register(server)
tickets.register(server)
tickets.register_build_spec(server)
analytics.register(server)
exports.register(server)
calendars.register(server)
glossary.register(server)
prompts.register(server)
docs_prompts.register(server)
views.register(server)


def mount(app: FastAPI) -> None:
    """Add /mcp/folio, behind the same token check as /mcp."""
    http.mount(app, server, "/mcp/folio")
