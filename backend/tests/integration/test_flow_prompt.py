"""RAD-201 (ADR 0072): changes for one ticket, and a person who
decides on what their own Claude delivered."""

from typing import Any

import pytest
from httpx import AsyncClient

from tests.conftest import Actor, Team, new_ticket
from tests.integration.test_flow_runs import FLOW, add_qa, publish_flow
from tests.integration.test_flow_runs_api import code
from tests.integration.test_restricted import restrict

API = "/api/v1"


@pytest.fixture
async def key(client: AsyncClient, board: Team) -> str:
    await publish_flow(client, board)
    return str((await new_ticket(client, board.member, title="Pay twice"))["key"])


async def start(client: AsyncClient, who: Actor, key: str, **body: Any) -> Any:
    url = f"{API}/tickets/{key}/flow-runs"
    return await client.post(url, headers=who.headers, json={"flow": FLOW, **body})


async def test_a_ticket_changes_who_does_a_step_and_the_flow_stays(
    client: AsyncClient, board: Team, key: str
) -> None:
    await add_qa(client, board)
    changes = {"build": {"agent": "agent-qa", "instructions": "Start with the tests"}}
    r = await start(client, board.member, key, changes=changes)
    assert r.status_code == 201, r.text
    run = r.json()
    assert run["steps"][0]["assignee"] == "agent-qa"
    assert run["brief"]["instructions"] == "Start with the tests"

    r = await client.get(f"{API}/flow-runs/{run['id']}", headers=board.viewer.headers)
    drawn = r.json()
    assert (drawn["title"], drawn["definition"]["stages"][0]["agent"]) == ("Pay twice", "agent-qa")
    flow = await client.get(
        f"{API}/flows/{FLOW}", headers=board.viewer.headers, params={"project": "PA"}
    )
    assert flow.json()["definition"]["stages"][0]["agent"] == "agent-backend"


async def test_changes_name_real_stages_agents_and_skills(
    client: AsyncClient, board: Team, key: str
) -> None:
    for changes, says in (
        ({"deploy": {"agent": "agent-qa"}}, "Its stages: build, test, ship"),
        ({"build": {"agent": "luis"}}, "not an agent"),
        ({"build": {"skills": ["nope"]}}, "does not exist"),
    ):
        r = await start(client, board.member, key, changes=changes)
        assert r.status_code == 422 and says in r.json()["detail"], r.text


async def test_a_run_shows_only_to_who_sees_its_ticket(
    client: AsyncClient, board: Team, key: str
) -> None:
    run = (await start(client, board.agent, key)).json()["id"]
    url = f"{API}/flow-runs/{run}"
    r = await client.get(url, headers=board.outsider.headers)
    assert r.status_code == 404 and code(r) == "run_not_found"
    level = {"name": "Legal confidencial", "include_participants": False}
    await client.post(f"{API}/projects/PA/security-levels", headers=board.admin.headers, json=level)
    assert (await restrict(client, board, key)).status_code == 200
    assert (await client.get(url, headers=board.member.headers)).status_code == 404
    assert (await client.get(url, headers=board.admin.headers)).status_code == 200
    missing = f"{API}/flow-runs/00000000-0000-0000-0000-000000000000"
    assert (await client.get(missing, headers=board.admin.headers)).status_code == 404


async def test_a_person_approves_in_the_app_what_their_claude_delivered(
    client: AsyncClient, board: Team, key: str
) -> None:
    """The instance admin works with a token in Claude and with a session in the app."""
    await client.put(
        f"{API}/projects/PA/members/{board.instance.handle}",
        headers=board.instance.headers,
        json={"role": "admin"},
    )
    r = await client.post(
        f"{API}/me/tokens", headers=board.instance.headers, json={"name": "claude"}
    )
    claude = {"Authorization": f"Bearer {r.json()['token']}"}
    run = f"{API}/tickets/{key}/flow-run"
    await start(client, Actor(board.instance.handle, claude), key)
    for body in ({}, {"outcome": "Tests pass"}, {"summary": "Released"}):
        r = await client.post(f"{run}/finish-step", headers=claude, json=body)
        assert r.status_code == 200, r.text
    assert (await client.get(f"{API}/flow-approvals", headers=claude)).json() == []
    r = await client.post(f"{run}/decide", headers=claude, json={"approve": True})
    assert r.status_code == 403 and "To approve" in r.json()["detail"]

    [waits] = (await client.get(f"{API}/flow-approvals")).json()
    assert (waits["ticket"], waits["step"]["summary"]) == (key, "Released")
    r = await client.post(f"{run}/decide", headers=board.instance.headers, json={"approve": True})
    assert r.status_code == 200 and r.json()["status"] == "done"
