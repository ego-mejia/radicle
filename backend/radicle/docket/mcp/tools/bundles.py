"""The .radicle file over MCP (ADR 0054): share an agent, a skill, a prompt, a view or a tour
with another Radicle, and import one. What comes in waits in To approve."""

import base64
import binascii
import io
import json
import zipfile
from typing import Annotated, Any, Literal

from mcp.server.mcpserver import Context, MCPServer
from pydantic import Field

from radicle.docket.mcp.tools.common import APIErrorMessage
from radicle.platform.mcp.api import api

MEDIA = "application/vnd.radicle+zip"
Ref = Annotated[
    str,
    Field(
        description="The agent's handle (agent, prompt), the skill's slug, the view's or tour's id"
    ),
]


def register(server: MCPServer) -> None:
    @server.tool()
    async def export_bundle(
        ctx: Context,
        kind: Literal["agent", "skill", "prompt", "view", "tour"],
        ref: Ref,
        version: Annotated[
            int | None, Field(ge=1, description="Skill or prompt version; default the approved one")
        ] = None,
    ) -> dict[str, Any]:
        """Share an agent (its folder, with its prompt in use and its approved skills), a skill,
        a prompt, a saved view (its blocks, never its numbers) or a tour as a .radicle file. It
        never carries tokens, keys, emails or tickets. Save content_base64 as `filename`, or pass it
        to import_bundle on the other Radicle."""
        path = {
            "agent": f"/agents/{ref}/bundle",
            "prompt": f"/agents/{ref}/prompt/bundle",
            "skill": f"/skills/{ref}/bundle",
            "view": f"/views/{ref}/bundle",
            "tour": f"/assistant/tours/{ref}/bundle",
        }[kind]
        params = {"version": version} if version and kind in ("skill", "prompt") else None
        async with api(ctx) as client:
            r = await client.raw(path, params=params)
        with zipfile.ZipFile(io.BytesIO(r.content)) as zf:
            manifest = json.loads(zf.read("manifest.json"))
        return {
            "filename": r.headers["content-disposition"].split('filename="')[1].rstrip('"'),
            "bytes": len(r.content),
            "manifest": manifest,
            "content_base64": base64.b64encode(r.content).decode(),
        }

    @server.tool()
    async def import_bundle(
        ctx: Context,
        content_base64: Annotated[str, Field(description="The .radicle file in base64, 5 MB max")],
        preview: Annotated[
            bool, Field(description="Only say what it would create, update or leave as it is")
        ] = False,
        agent: Annotated[
            str | None, Field(description="Prompts only: the agent that takes it, if not its own")
        ] = None,
    ) -> dict[str, Any]:
        """Import a .radicle file from another Radicle. Every skill and prompt version waits in
        To approve until a person approves it; a view or a tour is this person's at once.
        Importing the same file twice changes nothing.
        Importing an agent takes an instance admin."""
        try:
            content = base64.b64decode(content_base64, validate=True)
        except (binascii.Error, ValueError):
            raise APIErrorMessage("content_base64 is not valid base64.") from None
        async with api(ctx) as client:
            plan: dict[str, Any] = await client.call(
                "POST",
                f"/bundles/{'preview' if preview else 'import'}",
                files={"file": ("shared.radicle", content, MEDIA)},
                data={"agent": agent},
            )
        plan["next"] = (
            "Call again without preview to import it."
            if preview
            else "It is yours: open it with show_view."
            if plan["kind"] == "view"
            else "It is yours: it plays from Help, and update_tour shares it."
            if plan["kind"] == "tour"
            else "A person approves each version in To approve: see list_approvals."
        )
        return plan
