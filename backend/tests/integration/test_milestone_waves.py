"""The waves of a milestone and moving a ticket between them (RAD-214)."""

from typing import Any

import pytest
from httpx import AsyncClient

from tests.conftest import Team, new_ticket
from tests.integration.test_agent_minutes import API, patch

WAVES = f"{API}/projects/PA/milestones/V1/waves"


async def link(client: AsyncClient, team: Team, source: str, target: str) -> None:
    r = await client.post(
        f"{API}/tickets/{source}/links",
        headers=team.member.headers,
        json={"type": "blocks", "target": target},
    )
    assert r.status_code == 201, r.text


@pytest.fixture
async def plan(client: AsyncClient, board: Team) -> list[str]:
    """Three tickets of V1: the second waits for the first, the third is free."""
    m = board.member
    first = await new_ticket(
        client, m, milestone="V1", estimate_hours=8, agent_minutes=20, agent_minutes_max=45
    )
    second = await new_ticket(client, m, milestone="V1", estimate_hours=3, agent_minutes=10)
    third = await new_ticket(client, m, milestone="V1", estimate_hours=2)
    await new_ticket(client, m)  # outside the milestone
    keys = [t["key"] for t in (first, second, third)]
    await link(client, board, keys[0], keys[1])
    return keys


def shape(body: dict[str, Any]) -> list[list[str]]:
    return [[t["key"] for t in w["tickets"]] for w in body["waves"]]


async def test_waves_follow_the_blocking_links(
    client: AsyncClient, board: Team, plan: list[str]
) -> None:
    r = await client.get(WAVES, headers=board.member.headers)
    assert r.status_code == 200, r.text
    body = r.json()
    first, second, third = plan
    assert shape(body) == [[first, third], [second]]
    assert body["current"] == 1 and [w["current"] for w in body["waves"]] == [True, False]
    # A wave lasts as long as its slowest ticket; the milestone, the sum of its waves.
    assert body["waves"][0]["load"] == {
        "tickets": 2,
        "done": 0,
        "hours": 10.0,
        "minutes": 20,
        "minutes_max": 45,
        "without_minutes": 1,
    }
    assert body["total"]["minutes"] == 30 and body["total"]["minutes_max"] == 55
    assert body["total"]["hours"] == 13.0 and body["total"]["tickets"] == 3
    waiting = body["waves"][1]["tickets"][0]
    assert waiting["blocked_by"] == [first] and waiting["early"] == [] and not waiting["moved"]


async def test_moving_a_ticket_stays_in_its_history(
    client: AsyncClient, board: Team, plan: list[str]
) -> None:
    first, second, third = plan
    r = await patch(client, board, third, wave=3)
    assert r.status_code == 200 and r.json()["wave"] == 3
    r = await patch(client, board, second, wave=1)
    body = (await client.get(WAVES, headers=board.member.headers)).json()
    assert [w["wave"] for w in body["waves"]] == [1, 3]
    early = next(t for t in body["waves"][0]["tickets"] if t["key"] == second)
    assert early["moved"] and early["early"] == [first]  # it should wait for the first

    events = (
        await client.get(f"{API}/tickets/{third}/history", headers=board.member.headers)
    ).json()["items"]
    moved = [e for e in events if e["field"] == "wave"]
    assert [(e["old_value"], e["new_value"]) for e in moved] == [(None, 3)]

    await patch(client, board, second, wave=None)  # back to its links
    body = (await client.get(WAVES, headers=board.member.headers)).json()
    assert shape(body)[1] == [second]
    r = await patch(client, board, third, milestone=None)  # the wave goes with the milestone
    assert r.json()["wave"] is None


async def move(client: AsyncClient, team: Team, key: str, *statuses: str) -> None:
    for status in statuses:
        r = await client.post(
            f"{API}/tickets/{key}/transitions",
            headers=team.admin.headers,
            json={"to_status": status, "resolution": "done" if status == "Done" else None},
        )
        assert r.status_code == 200, r.text


async def test_the_current_wave_is_the_furthest_under_way(
    client: AsyncClient, board: Team, plan: list[str]
) -> None:
    first, second, third = plan

    async def current() -> int | None:
        body = (await client.get(WAVES, headers=board.member.headers)).json()
        assert [w["wave"] for w in body["waves"] if w["current"]] == [body["current"]]
        number: int | None = body["current"]
        return number

    assert await current() == 1  # nobody started: the first with work left
    await move(client, board, first, "In Progress", "In Review")
    await move(client, board, second, "In Progress")
    assert await current() == 2  # the first one still waits for its review
    await move(client, board, second, "In Review", "Done")
    assert await current() == 1
    await move(client, board, first, "Done")
    await move(client, board, third, "In Progress", "In Review", "Done")
    body = (await client.get(WAVES, headers=board.member.headers)).json()
    assert body["current"] is None and body["total"]["done"] == 3


async def test_waves_need_the_project_and_a_milestone_that_exists(
    client: AsyncClient, board: Team, plan: list[str]
) -> None:
    r = await client.get(WAVES.replace("V1", "V9"), headers=board.member.headers)
    assert r.status_code == 404 and "V9" in r.json()["detail"]
    r = await client.get(WAVES, headers=board.outsider.headers)
    assert r.status_code == 404


async def test_the_same_plan_as_blocks_of_the_kit(
    client: AsyncClient, board: Team, plan: list[str]
) -> None:
    first, second, _ = plan
    await patch(client, board, second, wave=1)
    r = await client.get(WAVES, headers=board.member.headers, params={"lang": "es"})
    tiles, tabs = r.json()["blocks"]
    assert [i["value"] for i in tiles["items"]] == ["0 de 3", "13 h", "20 min", "45 min"]
    waves, load = (tab["blocks"] for tab in tabs["tabs"])
    column = waves[0]["waves"][0]
    assert column["label"] == "Ola 1" and column["detail"] == "20 min (hasta 45 min)"
    cards = {t["key"]: t for t in column["tickets"]}
    assert cards[first]["size"] == 8 and cards[first]["size_label"] == "8 h · 20 min"
    assert cards[second]["warning"] == f"Espera a {first}, que no va antes"
    per_ticket, by_type, note = load
    assert [(i["value"], i["most"]) for i in per_ticket["items"]] == [(20, 45), (10, 10)]
    assert by_type["items"][0]["label"] == "Tareas (2)" and by_type["items"][0]["value"] == 30
    assert note["text"].startswith("1 sin estimación")


async def test_blocks_without_minutes_or_tickets(client: AsyncClient, board: Team) -> None:
    headers = board.member.headers
    empty = (await client.get(WAVES, headers=headers)).json()
    assert empty["blocks"][0]["text"] == "This milestone has no tickets yet."
    ticket = await new_ticket(client, board.member, milestone="V1")
    tabs = (await client.get(WAVES, headers=headers)).json()["blocks"][1]["tabs"]
    assert tabs[1]["blocks"][0]["text"] == "No ticket has an estimate yet."
    await patch(client, board, ticket["key"], estimate_hours=2.5)
    tiles, body = (await client.get(WAVES, headers=headers)).json()["blocks"]
    assert [i["value"] for i in tiles["items"]] == ["0 of 1", "2.5 h", 1]
    assert body["tabs"][0]["blocks"][0]["waves"][0]["detail"] == "2.5 h by hand"
    assert body["tabs"][1]["blocks"][0]["unit"] == "h"
