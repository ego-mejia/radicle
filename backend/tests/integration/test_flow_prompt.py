"""RAD-201 (ADR 0072): a flow as a prompt, changes for one ticket, copies and templates, and a
person who decides on what their own Claude delivered."""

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


async def prompt(client: AsyncClient, who: Actor, key: str, **params: str) -> Any:
    url = f"{API}/flows/{FLOW}/prompt"
    return await client.get(url, headers=who.headers, params={"ticket": key, **params})


async def test_the_prompt_says_the_ticket_the_steps_and_where_to_wait(
    client: AsyncClient, board: Team, key: str
) -> None:
    r = await prompt(client, board.viewer, key)
    assert r.status_code == 200, r.text
    text = r.json()["text"]
    assert text.startswith(f"Work on {key} of Radicle, Pay twice, with the flow Build-And-Test.")
    assert f'start_flow(key="{key}", flow="{FLOW}")' in text
    assert "1. Build (agent @agent-backend)" in text
    assert "Tests pass → Ship; Tests fail → Build (at most 1 times)" in text
    assert text.index("3. Ship") < text.index("Stop here: a person approves it")
    # Anyone may have written the issue behind the ticket.
    assert "describes the work" in text and "don't do it and call ask_human" in text
    assert f"/flows/{FLOW}?project=PA&ticket={key}" in text
    assert (await start(client, board.agent, key)).status_code == 201
    text = (await prompt(client, board.viewer, key, lang="es")).json()["text"]
    assert text.startswith(f"Trabaja en {key}") and "Ya está corriendo" in text
    assert "start_flow" not in text


async def test_a_prompt_needs_a_ticket_you_see_and_a_published_flow(
    client: AsyncClient, board: Team, key: str
) -> None:
    assert (await prompt(client, board.outsider, key)).status_code == 404
    assert (await prompt(client, board.member, "PA-99")).status_code == 404
    await publish_flow(client, board, "draft-only", publish=False)
    url = f"{API}/flows/draft-only/prompt"
    r = await client.get(url, headers=board.member.headers, params={"ticket": key})
    assert r.status_code == 409 and code(r) == "flow_not_published"
    await publish_flow(client, board, "other")
    await start(client, board.agent, key)
    r = await client.get(
        f"{API}/flows/other/prompt", headers=board.member.headers, params={"ticket": key}
    )
    assert r.status_code == 409 and FLOW in r.json()["detail"]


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
    assert "@agent-qa" in (await prompt(client, board.member, key)).json()["text"]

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
    assert (await prompt(client, board.member, key)).status_code == 404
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


async def test_a_flow_becomes_a_template_that_any_ticket_uses(
    client: AsyncClient, board: Team, key: str
) -> None:
    url = f"{API}/flows/{FLOW}/copy"
    body = {"name": "Arreglar un bug", "publish": True}
    here = {"project": "PA"}
    r = await client.post(url, headers=board.instance.headers, params=here, json=body)
    assert r.status_code == 201, r.text
    made = r.json()
    assert (made["slug"], made["scope"], made["published_version"]) == (
        "arreglar-un-bug",
        "global",
        1,
    )
    assert [s["key"] for s in made["definition"]["stages"]] == ["build", "test", "ship"]
    r = await client.post(
        f"{API}/tickets/{key}/flow-runs",
        headers=board.member.headers,
        json={"flow": "arreglar-un-bug"},
    )
    assert r.status_code == 201 and r.json()["flow_name"] == "Arreglar un bug"


async def test_who_may_copy_a_flow(client: AsyncClient, board: Team, key: str) -> None:
    url = f"{API}/flows/{FLOW}/copy"
    here = {"project": "PA"}
    copy = {"name": "Build and test", "to": "PA"}
    for slug in ("build-and-test-2", "build-and-test-3"):
        r = await client.post(url, headers=board.agent.headers, params=here, json=copy)
        assert r.status_code == 201 and r.json()["slug"] == slug, r.text
        assert r.json()["published_version"] is None
    for who, body, status in (
        (board.member, {"name": "For all"}, 403),
        (board.viewer, copy, 403),
        (board.outsider, copy, 404),
        (board.member, copy | {"publish": True}, 403),
        (board.agent, copy | {"publish": True}, 403),
        (board.member, copy | {"name": ""}, 422),
    ):
        r = await client.post(url, headers=who.headers, params=here, json=body)
        assert r.status_code == status, (who.handle, body, r.text)
