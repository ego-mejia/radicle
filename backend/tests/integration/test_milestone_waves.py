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


async def test_the_current_wave_is_the_first_with_work_left(
    client: AsyncClient, board: Team, plan: list[str]
) -> None:
    for key in (plan[0], plan[2]):
        for status in ("In Progress", "In Review", "Done"):
            r = await client.post(
                f"{API}/tickets/{key}/transitions",
                headers=board.admin.headers,
                json={"to_status": status, "resolution": "done" if status == "Done" else None},
            )
            assert r.status_code == 200, r.text
    body = (await client.get(WAVES, headers=board.member.headers)).json()
    assert body["current"] == 2 and body["waves"][0]["load"]["done"] == 2


async def test_waves_need_the_project_and_a_milestone_that_exists(
    client: AsyncClient, board: Team, plan: list[str]
) -> None:
    r = await client.get(WAVES.replace("V1", "V9"), headers=board.member.headers)
    assert r.status_code == 404 and "V9" in r.json()["detail"]
    r = await client.get(WAVES, headers=board.outsider.headers)
    assert r.status_code == 404
