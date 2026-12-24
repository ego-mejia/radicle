"""The map of a milestone's tickets (RAD-199, ADR 0074)."""

from typing import Any

from httpx import AsyncClient

from tests.conftest import Actor, Team, new_ticket
from tests.integration.test_flow_runs import FLOW, publish_flow
from tests.integration.test_milestone_waves import WAVES, link, shape

API = "/api/v1"


async def waves(client: AsyncClient, actor: Actor) -> dict[str, Any]:
    r = await client.get(WAVES, headers=actor.headers)
    assert r.status_code == 200, r.text
    return dict(r.json())


async def flow_of(client: AsyncClient, actor: Actor, key: str) -> dict[str, Any]:
    tickets = [t for w in (await waves(client, actor))["waves"] for t in w["tickets"]]
    return dict(next(t["flow"] for t in tickets if t["key"] == key))


async def move(client: AsyncClient, actor: Actor, key: str, verb: str, **body: Any) -> None:
    r = await client.post(f"{API}/tickets/{key}/flow-run/{verb}", headers=actor.headers, json=body)
    assert r.status_code == 200, r.text


async def test_how_far_each_ticket_is_in_its_flow(client: AsyncClient, board: Team) -> None:
    await publish_flow(client, board)
    m = board.member
    key = (await new_ticket(client, m, milestone="V1"))["key"]
    body = await waves(client, m)
    assert body["waves"][0]["tickets"][0]["flow"] is None
    r = await client.post(f"{API}/tickets/{key}/flow-runs", headers=m.headers, json={"flow": FLOW})
    assert r.status_code == 201, r.text
    flow = await flow_of(client, m, key)
    assert flow.pop("run") == r.json()["id"]
    assert flow == {
        "slug": FLOW,
        "name": "Build-And-Test",
        "status": "active",
        "step": "Build",
        "step_status": "ready",
        "done": 0,
        "count": 3,
        "waiting": False,
    }
    await move(client, m, key, "finish-step")
    assert (await flow_of(client, m, key))["done"] == 1
    # Back to building: what was built is done again, so it does not count.
    await move(client, m, key, "finish-step", outcome="Tests fail")
    again = await flow_of(client, m, key)
    assert (again["done"], again["step"]) == (0, "Build")
    await move(client, m, key, "finish-step")
    await move(client, m, key, "finish-step", outcome="Tests pass")
    await move(client, m, key, "finish-step")
    waiting = await flow_of(client, m, key)
    assert (waiting["done"], waiting["step"], waiting["waiting"]) == (2, "Ship", True)
    # A person sees it in the map; the last run is the one that counts.
    r = await client.post(f"{API}/tickets/{key}/flow-run/cancel", headers=m.headers)
    assert r.status_code == 200, r.text
    over = await flow_of(client, m, key)
    assert (over["status"], over["step"], over["waiting"]) == ("cancelled", None, False)


async def test_an_arrow_goes_away_with_its_link(client: AsyncClient, board: Team) -> None:
    m = board.member
    first, second = [(await new_ticket(client, m, milestone="V1"))["key"] for _ in range(2)]
    await link(client, board, first, second)
    [arrow] = (await waves(client, board.viewer))["links"]
    assert (arrow["source"], arrow["target"]) == (first, second)
    r = await client.delete(f"{API}/links/{arrow['id']}", headers=m.headers)
    assert r.status_code == 204
    body = await waves(client, board.viewer)
    assert body["links"] == [] and shape(body) == [[first, second]]
