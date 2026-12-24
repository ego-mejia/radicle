"""The glossary over MCP (RAD-213): your client suggests the terms it found in the docs, and
a Docs admin approves them. Radicle never writes them with a model."""

from typing import Annotated, Any

from mcp.server.mcpserver import Context, MCPServer
from pydantic import BaseModel, Field

from radicle.platform.mcp.api import api


class Term(BaseModel):
    term: str = Field(description="The organization's own word, product, acronym or name")
    definition: str = Field(description="One or two sentences, in the language of the docs")
    aliases: list[str] = Field(default_factory=list, description="Other names for it")
    source: str | None = Field(default=None, description="Id of the page it comes from")


def register(server: MCPServer) -> None:
    @server.tool()
    async def suggest_glossary_terms(
        ctx: Context,
        terms: Annotated[list[Term], Field(min_length=1, max_length=30)],
    ) -> dict[str, Any]:
        """Suggest glossary terms you found in the docs (the prompt build_glossary says how).
        They wait for a Docs admin's approval in Docs, Admin, Glossary. Terms already in
        the glossary, in any status, are skipped and listed. Takes the Docs creator role."""
        body = {"terms": [t.model_dump() for t in terms]}
        async with api(ctx) as client:
            out = await client.call("POST", "/folio/glossary/suggestions", json=body)
        suggested = [
            {"id": t["id"], "term": t["term"], "source": (t["source"] or {}).get("title")}
            for t in out["items"]
        ]
        return {"suggested": suggested, "skipped": out["skipped"]}
