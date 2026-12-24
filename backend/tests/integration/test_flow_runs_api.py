"""Flow runs over REST (RAD-114): a happy path, errors and permissions for each endpoint."""

from httpx import AsyncClient

from tests.conftest import Actor, Team, new_ticket
from tests.integration.test_flow_runs import FLOW, add_qa, publish_flow
from tests.integration.test_restricted import restrict

API = "/api/v1"


def code(r) -> str:  # type: ignore[no-untyped-def]
    return str(r.json().get("type", "")).rsplit("/", 1)[-1]


async def test_a_run_over_rest(client: AsyncClient, board: Team) -> None:
    await publish_flow(client, board, build_gate="agent")
    qa = await add_qa(client, board)
    key = (await new_ticket(client, board.member))["key"]
    run = f"{API}/tickets/{key}/flow-run"

    async def post(actor: Actor, path: str, **body: object) -> dict:
        r = await client.post(f"{run}/{path}", headers=actor.headers, json=body or None)
        assert r.status_code == 200, r.text
        return dict(r.json())

    r = await client.post(
        f"{API}/tickets/{key}/flow-runs", headers=board.agent.headers, json={"flow": FLOW}
    )
    assert r.status_code == 201, r.text
    out = r.json()
    assert (out["flow"], out["version"], out["stage"], out["outcomes"]) == (
        FLOW,
        1,
        "build",
        ["out"],
    )
    assert out["steps"][0]["assignee"] == "agent-backend" and out["steps"][0]["gate"] == "agent"
    assert out["brief"]["agent"] == "agent-backend" and out["brief"]["name"] == "Build"
    await post(board.agent, "start-step")
    out = await post(board.agent, "ask", question="Which database?")
    assert out["steps"][0]["status"] == "asking"
    r = await client.get(f"{API}/flow-approvals", headers=board.member.headers)
    [waits] = r.json()
    assert (waits["ticket"], waits["question"], waits["step"]["stage"]) == (
        key,
        "Which database?",
        "build",
    )
    out = await post(board.member, "answer", answer="Postgres")
    assert out["steps"][0]["questions"][0]["answered_by"] == "luis"
    out = await post(board.agent, "finish-step", summary="PR #12")
    assert out["steps"][0]["status"] == "review"
    out = await post(qa, "decide", approve=True, note="Looks good")
    assert [s["status"] for s in out["steps"]] == ["done", "ready"]
    assert out["steps"][0]["decided_by"] == "agent-qa" and out["outcomes"] == [
        "Tests pass",
        "Tests fail",
    ]
    out = await post(qa, "finish-step", outcome="Tests pass")
    assert out["steps"][-1]["notice"] and out["steps"][-1]["assignee"] is None
    out = await post(board.admin, "cancel")
    assert out["status"] == "cancelled" and out["stage"] is None and out["brief"] is None

    r = await client.get(f"{API}/tickets/{key}/flow-runs", headers=board.viewer.headers)
    assert [run["status"] for run in r.json()] == ["cancelled"]


async def test_flow_run_errors(client: AsyncClient, board: Team) -> None:
    await publish_flow(client, board)
    key = (await new_ticket(client, board.member))["key"]
    start = f"{API}/tickets/{key}/flow-runs"
    run = f"{API}/tickets/{key}/flow-run"
    h = board.agent.headers
    r = await client.post(f"{run}/start-step", headers=h)
    assert r.status_code == 404 and code(r) == "flow_run_not_found"
    r = await client.post(start, headers=h, json={"flow": "nope"})
    assert r.status_code == 404 and code(r) == "flow_not_found"
    r = await client.post(start, headers=h, json={})
    assert r.status_code == 422
    assert (await client.post(start, headers=h, json={"flow": FLOW})).status_code == 201
    r = await client.post(start, headers=h, json={"flow": FLOW})
    assert r.status_code == 409 and code(r) == "flow_run_active"
    r = await client.post(f"{run}/decide", headers=board.admin.headers, json={"approve": True})
    assert r.status_code == 409 and code(r) == "flow_step_state"
    r = await client.post(f"{run}/ask", headers=h, json={"question": ""})
    assert r.status_code == 422
    await client.post(f"{run}/finish-step", headers=h, json={})
    r = await client.post(f"{run}/finish-step", headers=board.member.headers, json={})
    assert r.status_code == 422 and code(r) == "flow_outcome_required"
    r = await client.post(f"{run}/answer", headers=board.member.headers, json={"answer": "x"})
    assert r.status_code == 409 and code(r) == "flow_step_state"
    r = await client.get(f"{API}/tickets/PA-99/flow-runs", headers=board.member.headers)
    assert r.status_code == 404


async def test_flow_run_permissions(client: AsyncClient, board: Team) -> None:
    await publish_flow(client, board)
    key = (await new_ticket(client, board.member))["key"]
    start = f"{API}/tickets/{key}/flow-runs"
    run = f"{API}/tickets/{key}/flow-run"
    r = await client.post(start, headers=board.viewer.headers, json={"flow": FLOW})
    assert r.status_code == 403
    r = await client.get(start, headers=board.outsider.headers)
    assert r.status_code == 404
    assert (
        await client.post(start, headers=board.agent.headers, json={"flow": FLOW})
    ).status_code == 201
    for path, body in (("start-step", None), ("cancel", None), ("ask", {"question": "Why?"})):
        r = await client.post(f"{run}/{path}", headers=board.viewer.headers, json=body)
        assert r.status_code == 403, (path, r.text)
    r = await client.post(f"{run}/ask", headers=board.agent.headers, json={"question": "Why?"})
    assert r.status_code == 200
    # Agents never answer for a person.
    r = await client.post(f"{run}/answer", headers=board.agent.headers, json={"answer": "Me"})
    assert r.status_code == 403 and code(r) == "flow_answer_needs_person"

    # A restricted ticket's question waits only for people who can see it.
    level = {"name": "Legal confidencial", "include_participants": False}
    r = await client.post(
        f"{API}/projects/PA/security-levels", headers=board.admin.headers, json=level
    )
    assert r.status_code == 201, r.text
    assert (await restrict(client, board, key)).status_code == 200
    r = await client.get(f"{API}/flow-approvals", headers=board.member.headers)
    assert r.json() == []
    r = await client.get(f"{API}/flow-approvals", headers=board.admin.headers)
    assert [w["ticket"] for w in r.json()] == [key]
