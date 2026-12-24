"""Writing a report over MCP (RAD-192, ADR 0079): Radicle checks the numbers and a person
approves the page."""

from datetime import date
from typing import Annotated, Any, Literal

from mcp.server.mcpserver import Context, MCPServer
from pydantic import BaseModel, Field

from radicle.folio.mcp.write import _explained
from radicle.platform.mcp.api import APIError, api


class NumberSource(BaseModel):
    """Where a number comes from: one of id, query or ticket."""

    number: Annotated[str, Field(description="As the text says it: 14, 2.5, 37%")]
    what: Annotated[str, Field(description="What it counts, in the language of the report")]
    id: Annotated[
        str | None, Field(description="Its id in get_report_numbers, same project and days")
    ] = None
    query: Annotated[str | None, Field(description="RQL that gives that many tickets")] = None
    ticket: Annotated[str | None, Field(description="Key of a ticket that says it")] = None


def register(server: MCPServer) -> None:
    @server.tool()
    async def save_report(
        ctx: Context,
        title: Annotated[str, Field(description="The result: 'Shop is on time: 9 of 14 done'")],
        answer: Annotated[
            str, Field(description="What they want to know, in 1 to 3 sentences. It goes first")
        ],
        sources: Annotated[
            list[NumberSource], Field(description="One per number the title or the text says")
        ],
        detail_md: Annotated[
            str, Field(description="The rest, in Markdown, only if it adds something")
        ] = "",
        project: Annotated[str | None, Field(description="Key: how a project is going")] = None,
        ticket: Annotated[str | None, Field(description="Or a closed ticket, to document")] = None,
        start: Annotated[date | None, Field(description="First day; 7 days if left out")] = None,
        end: Annotated[date | None, Field(description="Last day; today if left out")] = None,
        language: Literal["es", "en"] = "en",
        space: Annotated[
            str | None, Field(description="Docs space; the project's usual one if left out")
        ] = None,
        owner: Annotated[str | None, Field(description="Handle of a person, not yours")] = None,
        id: Annotated[str | None, Field(description="Page id, to write a report again")] = None,
    ) -> dict[str, Any]:
        """Write a report as a Docs page and send it to To approve. Radicle checks every
        number against its source and refuses the ones that are wrong or have none, saying
        which; it also adds the table of sources, so don't write one. Get the numbers from
        get_report_numbers and use them as they come, without working out others."""
        body: dict[str, Any] = {
            "title": title,
            "answer": answer,
            "detail_md": detail_md,
            "sources": [s.model_dump(exclude_none=True) for s in sources],
            "project": project,
            "ticket": ticket,
            "start": start.isoformat() if start else None,
            "end": end.isoformat() if end else None,
            "language": language,
            "owner": owner,
        }
        async with api(ctx) as client:
            try:
                if id:
                    sent = await client.call("PUT", f"/folio/nodes/{id}/report", json=body)
                else:
                    sent = await client.call("POST", "/folio/reports", json=body | {"space": space})
            except APIError as exc:
                raise _explained(exc) from exc
        return {"id": sent["node_id"], "title": sent["title"], "waits_in": "/approvals"}
