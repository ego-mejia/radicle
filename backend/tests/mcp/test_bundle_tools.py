"""export_bundle and import_bundle (ADR 0054): one success and an actionable error each."""

import base64

from httpx import AsyncClient

from tests.conftest import Actor
from tests.integration.test_agent_folder import build_bolt
from tests.integration.test_bundles_import import skill_file
from tests.mcp.conftest import McpFor, error_text, payload
from tests.mcp.test_agent_skill_tools import approver


async def test_export_bundle(client: AsyncClient, admin: Actor, mcp_for: McpFor) -> None:
    bolt = await build_bolt(client, admin)
    async with mcp_for(bolt) as mcp:
        out = payload(await mcp.call_tool("export_bundle", {"kind": "skill", "ref": "diagrams"}))
        assert out["filename"] == "diagrams.radicle"
        assert (out["manifest"]["kind"], out["manifest"]["version"]) == ("skill", 1)
        assert base64.b64decode(out["content_base64"]).startswith(b"PK")
        args = {"kind": "prompt", "ref": "bolt", "version": 2}
        out = payload(await mcp.call_tool("export_bundle", args))
        assert out["filename"] == "bolt-prompt-v2.radicle"
        out = payload(await mcp.call_tool("export_bundle", {"kind": "agent", "ref": "bolt"}))
        kinds = [c["kind"] for c in out["manifest"]["contents"]]
        assert out["filename"] == "bolt.radicle" and kinds == ["agent", "prompt", "skill"]
        result = await mcp.call_tool("export_bundle", {"kind": "agent", "ref": "ghost"})
        assert "No agent @ghost" in error_text(result)


async def test_import_bundle_waits_for_approval(
    client: AsyncClient, admin: Actor, mcp_for: McpFor
) -> None:
    bolt = await build_bolt(client, admin)
    mona = await approver(client, admin)
    shared = base64.b64encode(skill_file("charts", "# Charts\n")).decode()
    async with mcp_for(bolt) as mcp:
        plan = payload(
            await mcp.call_tool("import_bundle", {"content_base64": shared, "preview": True})
        )
        assert plan["imported"] is False and plan["items"][0]["action"] == "create"
        assert "without preview" in plan["next"]
        plan = payload(await mcp.call_tool("import_bundle", {"content_base64": shared}))
        assert plan["imported"] is True and "list_approvals" in plan["next"]
        waiting = payload(await mcp.call_tool("list_approvals"))
        assert any(i["kind"] == "skill" and i.get("skill") == "charts" for i in waiting)
        again = payload(await mcp.call_tool("import_bundle", {"content_base64": shared}))
        assert again["items"][0]["action"] == "unchanged"

        assert "not valid base64" in error_text(
            await mcp.call_tool("import_bundle", {"content_base64": "%%%"})
        )
        agent = payload(await mcp.call_tool("export_bundle", {"kind": "agent", "ref": "bolt"}))
        result = await mcp.call_tool("import_bundle", {"content_base64": agent["content_base64"]})
        assert "Only an instance admin imports an agent" in error_text(result)
    async with mcp_for(mona) as mcp:
        plan = payload(
            await mcp.call_tool("import_bundle", {"content_base64": agent["content_base64"]})
        )
        assert [i["action"] for i in plan["items"]] == ["unchanged"] * 3
