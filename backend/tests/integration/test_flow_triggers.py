"""What starts a flow (RAD-197, ADR 0073): by hand, on a schedule or from GitHub."""

from datetime import UTC, datetime
from typing import Any

from httpx import AsyncClient, Response

from tests.conftest import Actor, Team, new_ticket
from tests.integration.test_flow_runs import FLOW, publish_flow

API = "/api/v1"
TRIGGER = f"{API}/flows/{FLOW}/trigger"
IN_PA = {"project": "PA"}
MONDAYS = {
    "kind": "schedule",
    "every": "mon",
    "at": "09:00",
    "timezone": "America/Mexico_City",
    "area": "Backend",
}


def code(r: Response) -> str:
    return str(r.json().get("type", "")).rsplit("/", 1)[-1]


async def put(client: AsyncClient, actor: Actor, **body: Any) -> Response:
    return await client.put(TRIGGER, headers=actor.headers, params=IN_PA, json=body)


async def test_a_project_admin_says_when_it_runs(client: AsyncClient, board: Team) -> None:
    await publish_flow(client, board)
    r = await client.get(TRIGGER, headers=board.viewer.headers, params=IN_PA)
    assert r.status_code == 200 and r.json()["kind"] == "manual"
    r = await put(client, board.admin, **MONDAYS)
    assert r.status_code == 200, r.text
    out = r.json()
    assert (out["every"], out["at"], out["area"]) == ("mon", "09:00", "Backend")
    due = datetime.fromisoformat(out["next_run_at"])
    assert due > datetime.now(UTC) and (due.weekday(), due.hour) == (0, 15)
    assert out["set_by"] and out["problem"] is None

    # By hand again: nothing is left of it.
    r = await put(client, board.admin, kind="manual")
    assert r.status_code == 200 and r.json()["kind"] == "manual"
    r = await client.get(f"{API}/audit", headers=board.instance.headers)
    assert r.text.count("flow.trigger") >= 2


async def test_what_does_not_make_sense_says_why(client: AsyncClient, board: Team) -> None:
    await publish_flow(client, board, publish=False)
    assert code(await put(client, board.admin, **MONDAYS)) == "flow_not_published"
    url = f"{API}/flows/{FLOW}/versions/1/publish"
    await client.post(url, headers=board.admin.headers, params=IN_PA)
    for wrong in (
        {"every": None},
        {"at": None},
        {"at": "9 am"},
        {"timezone": "Mexico City"},
        {"area": None},
        {"area": "Nowhere"},
    ):
        r = await put(client, board.admin, **{**MONDAYS, **wrong})
        assert r.status_code == 422, (wrong, r.text)
        assert r.json()["errors"][0]["field"].endswith(next(iter(wrong))), r.text
    r = await put(client, board.admin, kind="github.push", repo="monica/shop", area="Backend")
    assert r.status_code == 422 and "GitHub tab" in r.json()["detail"]
    r = await client.get(f"{API}/flows/nope/trigger", headers=board.admin.headers, params=IN_PA)
    assert code(r) == "flow_not_found"


async def test_only_a_person_who_administers_the_project_sets_it(
    client: AsyncClient, board: Team
) -> None:
    await publish_flow(client, board)
    assert (await put(client, board.member, **MONDAYS)).status_code == 403
    assert (await put(client, board.outsider, **MONDAYS)).status_code == 404
    r = await client.get(TRIGGER, headers=board.outsider.headers, params=IN_PA)
    assert r.status_code == 404
    url = f"{API}/projects/PA/members/agent-backend"
    await client.put(url, headers=board.instance.headers, json={"role": "admin"})
    assert code(await put(client, board.agent, **MONDAYS)) == "flow_trigger_forbidden"


async def test_run_now_on_a_new_ticket_or_on_one(client: AsyncClient, board: Team) -> None:
    await publish_flow(client, board)
    url = f"{API}/flows/{FLOW}/run"

    async def run(actor: Actor, **body: Any) -> Response:
        return await client.post(url, headers=actor.headers, params=IN_PA, json=body)

    r = await run(board.member, title="Check who can open the shop", area="Backend")
    assert r.status_code == 201, r.text
    out = r.json()
    assert out["trigger"]["kind"] == "manual" and out["started_by"] == "luis"
    assert (out["stage"], out["steps"][0]["assignee"]) == ("build", "agent-backend")
    r = await client.get(f"{API}/tickets/{out['ticket']}", headers=board.member.headers)
    assert r.json()["title"] == "Check who can open the shop"
    assert (r.json()["type"], r.json()["assignee"]["handle"]) == ("task", "agent-backend")

    key = (await new_ticket(client, board.member))["key"]
    changes = {"build": {"instructions": "Only the cart"}}
    r = await run(board.member, ticket=key, changes=changes)
    assert r.status_code == 201 and r.json()["ticket"] == key
    assert r.json()["brief"]["instructions"] == "Only the cart"

    assert (await run(board.member, title="No area")).status_code == 422
    assert (await run(board.viewer, title="A viewer", area="Backend")).status_code == 403
    assert (await run(board.outsider, title="Not theirs", area="Backend")).status_code == 404
