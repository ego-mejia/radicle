"""Tours over MCP (RAD-211): someone asks their Claude how something is done, and it leaves a
walkthrough in Help."""

import base64

from httpx import AsyncClient

from tests.conftest import Team
from tests.mcp.conftest import McpFor, error_text, payload

STEPS = [
    {"target": "nav.approvals", "action": "click", "text": "What waits for you is here."},
    {"target": "approvals.inbox", "action": "point", "text": "Approve each one."},
]


async def test_from_the_chat_to_help(client: AsyncClient, team: Team, mcp_for: McpFor) -> None:
    async with mcp_for(team.member) as mcp:
        found = payload(await mcp.call_tool("list_tour_targets", {"about": "approv"}))
        assert "nav.approvals" in [t["target"] for t in found] and len(found) < 20
        known = {t["target"]: t for t in payload(await mcp.call_tool("list_tour_targets", {}))}
        assert known["ticket-form.submit"]["only"] == "point"
        assert known["ticket-form.submit"]["after_clicking"] == "topbar.create-ticket"

        wrong = [STEPS[0] | {"target": "nav.aprovals"}]
        said = error_text(await mcp.call_tool("create_tour", {"title": "X", "steps": wrong}))
        assert "Step 1" in said and "nav.approvals" in said

        made = payload(await mcp.call_tool("create_tour", {"title": "Aprobar", "steps": STEPS}))
        assert made["steps"] == STEPS and made["mine"] and not made["shared"]
        assert made["play"].endswith(f"/help?tour={made['id']}")
        args = {"tour": "aprobar", "shared": True, "description": "Lo que espera"}
        assert payload(await mcp.call_tool("update_tour", args))["shared"]
        lost = error_text(await mcp.call_tool("update_tour", {"tour": "Otro", "title": "Y"}))
        assert "There are: Aprobar." in lost

        out = payload(await mcp.call_tool("export_bundle", {"kind": "tour", "ref": made["id"]}))
        assert base64.b64decode(out["content_base64"])[:2] == b"PK"
        assert payload(await mcp.call_tool("delete_tour", {"tour": made["id"]}))["deleted"]
        args = {"content_base64": out["content_base64"]}
        back = payload(await mcp.call_tool("import_bundle", args))
        assert back["kind"] == "tour" and "update_tour" in back["next"]

    async with mcp_for(team.agent) as mcp:
        args = {"title": "Aprobar", "steps": STEPS}
        assert payload(await mcp.call_tool("create_tour", args))["shared"]
    async with mcp_for(team.member) as mcp:
        twice = error_text(await mcp.call_tool("delete_tour", {"tour": "Aprobar"}))
        assert "Use the id" in twice and team.agent.handle in twice
        assert len(payload(await mcp.call_tool("list_tours", {}))) == 2
