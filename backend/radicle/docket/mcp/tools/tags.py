"""A project's tag catalog over MCP: what each tag means and when it goes (RAD-200)."""

from typing import Annotated, Any, Literal

from mcp.server.mcpserver import Context, MCPServer
from pydantic import BaseModel, ConfigDict, Field

from radicle.docket.mcp.tools.common import Key
from radicle.platform.mcp.api import api

Project = Annotated[str, Field(description="Project key, e.g. PA")]
HOW_TO_USE = (
    "Give a ticket every tag whose rules it meets; it can take several. Rules with "
    "checked=true are RQL conditions Radicle evaluates; judge the others yourself."
)


class TagEntry(BaseModel):
    model_config = ConfigDict(extra="forbid")

    tag: str
    description: str = ""
    rules: list[str] = Field(default_factory=list, description="When a ticket takes the tag")


def catalog_entries(c: dict[str, Any]) -> list[dict[str, Any]]:
    return [
        {
            "tag": e["tag"],
            "description": e["description"],
            "rules": [
                {"text": text, "checked": checked}
                for text, checked in zip(e["rules"], e["checked"], strict=True)
            ],
            "from": e["source"],
            "tickets": e["tickets"],
        }
        for e in c["entries"]
    ]


def register(server: MCPServer) -> None:
    @server.tool()
    async def get_tag_catalog(
        ctx: Context,
        project: Project,
        ticket: Annotated[
            Key | None, Field(description="Also say which tags its checked rules suggest")
        ] = None,
    ) -> dict[str, Any]:
        """The project's tags: what each one means and the rules for when a ticket
        takes it. Call it before tagging a ticket you create or edit."""
        async with api(ctx) as client:
            c = await client.call("GET", f"/projects/{project}/tag-catalog")
            out: dict[str, Any] = {
                "project": c["project"],
                "template": c["template"],
                "tags": catalog_entries(c),
                "how_to_use": HOW_TO_USE if c["entries"] else "This project has no tag catalog.",
            }
            if ticket:
                t = await client.call("GET", f"/tickets/{ticket}")
                draft = {
                    "title": t["title"],
                    "description_md": t["description_md"],
                    "type": t["type"],
                    "priority": t["priority"],
                    "area": t["area"],
                    "estimate_hours": t["estimate_hours"],
                    "tags": t["tags"],
                }
                s = await client.call(
                    "POST", f"/projects/{project}/tag-catalog/suggest", json=draft
                )
                out["suggested_for_ticket"] = {"key": t["key"], "tags": s["suggested"]}
        return out

    @server.tool()
    async def set_tag_catalog(
        ctx: Context,
        project: Project,
        entries: Annotated[list[TagEntry], Field(description="[{tag, description, rules}]")],
        mode: Annotated[
            Literal["merge", "replace"],
            Field(description="merge: same tag updates, new ones add; replace: only these"),
        ] = "merge",
    ) -> dict[str, Any]:
        """Import tags into the project's own catalog (project admins). Write a rule
        as an RQL condition, like `estimate_hours <= 4` or `title ~ error`, for Radicle
        to check it and suggest the tag."""
        body = {"entries": [e.model_dump() for e in entries], "mode": mode}
        async with api(ctx) as client:
            c = await client.call("PUT", f"/projects/{project}/tag-catalog", json=body)
        return {"project": c["project"], "template": c["template"], "tags": catalog_entries(c)}
