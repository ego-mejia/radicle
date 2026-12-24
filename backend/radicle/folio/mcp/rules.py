"""The team's rules over MCP (RAD-191, ADR 0070): an agent reads them before it changes code,
and proposes one when something keeps breaking."""

from typing import Annotated, Any, Literal

from mcp.server.mcpserver import Context, MCPServer
from mcp.server.mcpserver.exceptions import ToolError
from pydantic import Field

from radicle.folio.mcp.write import _explained
from radicle.platform.mcp.api import APIError, api


def _short(r: dict[str, Any]) -> dict[str, Any]:
    return {
        "id": r["node"]["id"],
        "pattern": r["title"],
        "project": r["project"],
        "rule": r["rule"],
        "why": r["why"],
        "check": r["check"],
        "times": len(r["cases"]),
        "tickets": [f"{c['key']}: {c['what']}" if c["what"] else c["key"] for c in r["cases"]],
    }


def register(server: MCPServer) -> None:
    @server.tool()
    async def list_rules(
        ctx: Context,
        project: Annotated[str | None, Field(description="Project key, e.g. PA")] = None,
        q: Annotated[str | None, Field(description="In its text or tickets")] = None,
    ) -> dict[str, Any]:
        """The team's rules, each from something that kept breaking: the rule, why, how to
        check it and the tickets where it happened. Read a project's rules before changing
        its code. `waiting` are not in force: a person has not approved them."""
        params = {k: v for k, v in {"project": project, "q": q}.items() if v}
        async with api(ctx) as client:
            found = await client.call("GET", "/folio/rules", params=params)
        return {
            "rules": [_short(r) for r in found["items"]],
            "waiting": [_short(r) for r in found["waiting"]],
        }

    @server.tool()
    async def save_rule(
        ctx: Context,
        id: Annotated[str | None, Field(description="Page id, to change one")] = None,
        space: Annotated[str | None, Field(description="Or a space key, to add one")] = None,
        pattern: Annotated[
            str | None, Field(description="What keeps breaking, as its title")
        ] = None,
        rule: Annotated[str | None, Field(description="What to do, in a sentence or two")] = None,
        why: Annotated[str | None, Field(description="The cause behind it")] = None,
        check: Annotated[str | None, Field(description="How anyone checks it was followed")] = None,
        tickets: Annotated[
            list[str] | None, Field(description='One per ticket: "PA-4: what broke there"')
        ] = None,
        project: Annotated[str | None, Field(description="Key of the project it is for")] = None,
        language: Literal["es", "en"] | None = None,
        owner: Annotated[str | None, Field(description="Handle of a person, not yours")] = None,
    ) -> dict[str, Any]:
        """Write a rule as a draft page: a new one in a space, or some sections of one that
        exists, leaving the others. `missing` says what it still needs; then send it with
        submit_for_publication, and a person approves it. Check list_rules first."""
        if (id is None) == (space is None):
            raise ToolError("Send id (a rule's page) or space (to add one), one of them.")
        if space and not pattern:
            raise ToolError("A new rule needs `pattern`: what keeps breaking, as its title.")
        sent = {
            "title": pattern,
            "rule": rule,
            "why": why,
            "check": check,
            "tickets": tickets,
            "project": project,
            "language": language,
            "owner": owner,
        }
        body = {k: v for k, v in sent.items() if v is not None}
        where = ("PATCH", f"/folio/nodes/{id}/rule")
        if space:
            where = ("POST", f"/folio/spaces/{space}/rules")
        async with api(ctx) as client:
            try:
                saved = await client.call(*where, json=body)
            except APIError as exc:
                raise _explained(exc) from exc
        return {"id": saved["node"]["id"], "missing": saved["missing"]}
