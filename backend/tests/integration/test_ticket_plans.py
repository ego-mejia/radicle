"""The map of a milestone's tickets, and making them from a plan (RAD-199, ADR 0074)."""

from typing import Any

import pytest
from httpx import AsyncClient, Response

from tests.conftest import Actor, Team, new_ticket
from tests.integration.test_flow_runs import FLOW, publish_flow
from tests.integration.test_milestone_waves import WAVES, link, shape

API = "/api/v1"
PLAN = f"{API}/projects/PA/milestones/V1/tickets"


def row(title: str, *, parallel: bool = False, **more: Any) -> dict[str, Any]:
    return {"title": title, "area": "Backend", "parallel": parallel, **more}


async def send(client: AsyncClient, actor: Actor, *rows: Any, **more: Any) -> Response:
    return await client.post(PLAN, headers=actor.headers, json={"tickets": list(rows), **more})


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


async def test_a_plan_becomes_waves(client: AsyncClient, board: Team) -> None:
    r = await send(
        client,
        board.member,
        row("Save the theme on the server", estimate_hours=3, agent_minutes=20, tags=["theme"]),
        row("Check the theme end to end", parallel=True, type="bug"),
        row("Take the theme out of Docs", description_md="- [ ] Gone"),
        row("Write it down"),
    )
    assert r.status_code == 201, r.text
    made = r.json()
    a, b, c, d = (t["key"] for t in made["tickets"])
    assert made["waves"] == {a: 1, b: 1, c: 2, d: 3}
    assert [t["blocked_by"] for t in made["tickets"]] == [[], [], [a, b], [c]]
    assert not any(t["moved"] for t in made["tickets"])
    body = await waves(client, board.member)
    assert shape(body) == [[a, b], [c], [d]]
    assert [(x["source"], x["target"]) for x in body["links"]] == [(a, c), (b, c), (c, d)]
    ticket = (await client.get(f"{API}/tickets/{c}", headers=board.member.headers)).json()
    assert ticket["milestone"] == "V1" and len(ticket["checklist"]) == 1


async def test_a_plan_after_the_waves_there_are(client: AsyncClient, board: Team) -> None:
    old = (await new_ticket(client, board.member, milestone="V1"))["key"]
    r = await send(client, board.member, row("One"), row("Two"), first_wave=2)
    one, two = (t["key"] for t in r.json()["tickets"])
    assert r.json()["waves"] == {one: 2, two: 3}
    # Only the first ones are put there; the rest follow their links.
    assert [t["moved"] for t in r.json()["tickets"]] == [True, False]
    assert shape(await waves(client, board.member)) == [[old], [one], [two]]


@pytest.mark.parametrize(
    ("rows", "field", "says"),
    [
        ([], "tickets", "from 1 to 50"),
        ([row("One")] * 51, "tickets", "from 1 to 50"),
        ([row("One"), {"title": "Two"}], "tickets.1.area", "Ticket 2 of the plan (Two): Area"),
        ([row("One"), row(" ")], "tickets.1.title", "Ticket 2 of the plan: "),
        ([row("One", type="draft")], "tickets.0.type", "Ticket 1 is a draft"),
    ],
)
async def test_a_wrong_plan_makes_nothing(
    client: AsyncClient, board: Team, rows: list[Any], field: str, says: str
) -> None:
    r = await send(client, board.member, *rows)
    assert r.status_code == 422, r.text
    assert says in r.json()["detail"] and r.json()["errors"][0]["field"] == field
    assert (await waves(client, board.member))["waves"] == []


async def test_who_makes_a_plan(client: AsyncClient, board: Team) -> None:
    rows = (row("One"), row("Two"))
    assert (await send(client, board.viewer, *rows)).status_code == 403
    assert (await send(client, board.outsider, *rows)).status_code == 404
    missing = PLAN.replace("V1", "V9")
    r = await client.post(missing, headers=board.member.headers, json={"tickets": [row("One")]})
    assert r.status_code == 404
    # Tickets one after another are linked, so whoever makes them has to be able to link.
    r = await client.put(
        f"{API}/projects/PA/permissions",
        headers=board.admin.headers,
        json={"member": {"link.manage": False}},
    )
    assert r.status_code == 200, r.text
    assert (await send(client, board.member, *rows)).status_code == 403
    assert (await send(client, board.member, row("One"), row("Two", parallel=True))).is_success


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
