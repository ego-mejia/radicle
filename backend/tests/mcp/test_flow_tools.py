"""Flow tools: one success and an actionable error each."""

from httpx import AsyncClient

from tests.conftest import Team
from tests.integration.test_flows import definition
from tests.mcp.conftest import McpFor, error_text, payload


async def test_flow_tools(client: AsyncClient, team: Team, mcp_for: McpFor) -> None:
    template = {"slug": "ship-a-feature", "name": "Ship a feature", "definition": definition()}
    r = await client.post("/api/v1/flows", headers=team.instance.headers, json=template)
    assert r.status_code == 201, r.text
    pa = {"project": "PA", "slug": "ship-a-feature"}
    async with mcp_for(team.agent) as mcp:
        flows = payload(await mcp.call_tool("list_flows", {"project": "PA"}))
        assert [(f["slug"], f["scope"]) for f in flows] == [("ship-a-feature", "global")]
        # Editing the template through a project explains how to make the project's copy.
        changed = {**pa, "definition": definition({"deliverable": "A PR"})}
        assert "based_on" in error_text(await mcp.call_tool("update_flow", changed))
        copy = {**pa, "name": "Ship in PA", "based_on": "ship-a-feature"}
        flow = payload(await mcp.call_tool("create_flow", copy))
        assert flow["scope"] == "project" and flow["latest"] == {"number": 1, "status": "draft"}
        v = payload(await mcp.call_tool("update_flow", {**changed, "note": "Deliverable"}))
        assert v["number"] == 1 and v["definition"]["stages"][1]["deliverable"] == "A PR"
        # An agent drafts but never publishes.
        result = await mcp.call_tool("publish_flow_version", {**pa, "number": 1})
        assert "person" in error_text(result).lower()
        got = payload(await mcp.call_tool("get_flow", pa))
        assert got["version"]["note"] == "Deliverable" and got["published_version"] is None
        bad = {**pa, "slug": "x", "name": "X", "definition": definition({"skills": ["nope"]})}
        assert "does not exist" in error_text(await mcp.call_tool("create_flow", bad))
    async with mcp_for(team.admin) as mcp:
        v = payload(await mcp.call_tool("publish_flow_version", {**pa, "number": 1}))
        assert v["status"] == "published" and v["published_by"] == "ana"
        got = payload(await mcp.call_tool("get_flow", {**pa, "version": 1}))
        assert got["published_version"] == 1 and got["version"]["status"] == "published"
        assert "no v9" in error_text(await mcp.call_tool("get_flow", {**pa, "version": 9}))
        wf = payload(await mcp.call_tool("flow_workflow", pa))
        assert wf["version"] == 1 and wf["statuses"][1]["gate"] == "human"
        assert "no v9" in error_text(await mcp.call_tool("flow_workflow", {**pa, "version": 9}))
        copy = {**pa, "name": "Ship again", "to": "PA", "publish": True}
        made = payload(await mcp.call_tool("copy_flow", copy))
        assert (made["slug"], made["published_version"]) == ("ship-again", 1)
        no = await mcp.call_tool("copy_flow", {**pa, "name": "For everyone"})
        assert "instance admins" in error_text(no)
