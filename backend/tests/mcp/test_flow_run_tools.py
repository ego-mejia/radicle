"""Flow run tools (RAD-114): an agent moves a ticket's flow; one success and an actionable
error each."""

from httpx import AsyncClient

from tests.conftest import Team, new_ticket
from tests.integration.test_flow_runs import FLOW, add_qa, publish_flow
from tests.mcp.conftest import McpFor, error_text, payload


async def test_an_agent_works_its_stage_and_hands_it_on(
    client: AsyncClient, board: Team, mcp_for: McpFor
) -> None:
    await publish_flow(client, board, build_gate="agent")
    qa = await add_qa(client, board)
    key = (await new_ticket(client, board.member))["key"]
    async with mcp_for(board.agent) as mcp:
        assert payload(await mcp.call_tool("get_flow_run", {"key": key})) is None
        assert "no flow running" in error_text(await mcp.call_tool("start_step", {"key": key}))
        missing = await mcp.call_tool("start_flow", {"key": key, "flow": "nope"})
        assert "No flow 'nope'" in error_text(missing)
        wrong = {"key": key, "flow": FLOW, "changes": {"deploy": {"skills": []}}}
        assert "no stage 'deploy'" in error_text(await mcp.call_tool("start_flow", wrong))
        asked = {"build": {"instructions": "Small steps"}}
        run = payload(
            await mcp.call_tool("start_flow", {"key": key, "flow": FLOW, "changes": asked})
        )
        assert run["brief"]["name"] == "Build" and run["next"].startswith("Call start_step")
        assert run["brief"]["instructions"] == "Small steps"
        text = await mcp.get_prompt("run_flow", {"ticket": key, "flow": FLOW, "lang": "es"})
        assert "Ya está corriendo" in text.messages[0].content.text
        run = payload(await mcp.call_tool("start_step", {"key": key}))
        assert run["steps"][0]["status"] == "running"
        run = payload(await mcp.call_tool("ask_human", {"key": key, "question": "Postgres?"}))
        assert "person to answer" in run["next"]
    r = await client.post(
        f"/api/v1/tickets/{key}/flow-run/answer",
        headers=board.member.headers,
        json={"answer": "Yes"},
    )
    assert r.status_code == 200, r.text
    async with mcp_for(board.agent) as mcp:
        run = payload(await mcp.call_tool("get_flow_run", {"key": key}))
        assert run["steps"][0]["questions"][0]["answer"] == "Yes"
        run = payload(await mcp.call_tool("finish_step", {"key": key, "summary": "PR #12"}))
        assert "another agent" in run["next"]
        own = await mcp.call_tool("review_step", {"key": key})
        assert "someone else" in error_text(own)
    async with mcp_for(qa) as mcp:
        [waits] = [
            i for i in payload(await mcp.call_tool("list_approvals")) if i["kind"] == "flow_step"
        ]
        assert (waits["ticket"], waits["waits_for"], waits["note"]) == (key, "review", "PR #12")
        run = payload(await mcp.call_tool("review_step", {"key": key, "note": "Fine"}))
        assert run["stage"] == "test" and "Tests pass, Tests fail" in run["next"]
        bad = await mcp.call_tool("finish_step", {"key": key, "outcome": "maybe"})
        assert "Tests pass, Tests fail" in error_text(bad)
        run = payload(await mcp.call_tool("finish_step", {"key": key, "outcome": "Tests fail"}))
        assert run["steps"][-1]["assignee"] == "agent-backend"
        run = payload(await mcp.call_tool("cancel_flow_run", {"key": key}))
        assert run["status"] == "cancelled" and run["next"] == "The run is cancelled."
        assert "no flow running" in error_text(await mcp.call_tool("cancel_flow_run", {"key": key}))
