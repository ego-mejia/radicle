"""Minutes with agents and the wave of a ticket: what fits and what they need (RAD-214)."""

from typing import Any

import pytest
from httpx import AsyncClient

from tests.conftest import Team, new_ticket

API = "/api/v1"


async def patch(client: AsyncClient, team: Team, key: str, **changes: Any) -> Any:
    ticket = (await client.get(f"{API}/tickets/{key}", headers=team.member.headers)).json()
    body = {**changes, "expected_version": ticket["version"]}
    return await client.patch(f"{API}/tickets/{key}", headers=team.member.headers, json=body)


async def test_a_ticket_keeps_its_minutes_and_wave(client: AsyncClient, board: Team) -> None:
    ticket = await new_ticket(
        client, board.member, milestone="V1", agent_minutes=20, agent_minutes_max=45, wave=2
    )
    assert (ticket["agent_minutes"], ticket["agent_minutes_max"], ticket["wave"]) == (20, 45, 2)
    r = await patch(client, board, ticket["key"], agent_minutes=None)  # clears both
    assert r.json()["agent_minutes"] is None and r.json()["agent_minutes_max"] is None
    r = await patch(client, board, ticket["key"], milestone=None)  # the wave goes with it
    assert r.json()["wave"] is None


@pytest.mark.parametrize(
    ("changes", "field"),
    [
        ({"wave": 0}, "wave"),
        ({"agent_minutes": 0}, "agent_minutes"),
        ({"agent_minutes": 30, "agent_minutes_max": 20}, "agent_minutes_max"),
        ({"agent_minutes_max": 20}, "agent_minutes_max"),
    ],
)
async def test_bad_numbers_say_what_fits(
    client: AsyncClient, board: Team, changes: dict[str, int], field: str
) -> None:
    ticket = await new_ticket(client, board.member, milestone="V1")
    r = await patch(client, board, ticket["key"], **changes)
    assert r.status_code == 422 and r.json()["errors"][0]["field"] == field


async def test_a_wave_needs_a_milestone(client: AsyncClient, board: Team) -> None:
    ticket = await new_ticket(client, board.member)
    r = await patch(client, board, ticket["key"], wave=2)
    assert r.status_code == 422 and "milestone" in r.json()["detail"]


async def test_someone_outside_the_project_cannot_set_them(
    client: AsyncClient, board: Team
) -> None:
    ticket = await new_ticket(client, board.member)
    r = await client.patch(
        f"{API}/tickets/{ticket['key']}",
        headers=board.outsider.headers,
        json={"agent_minutes": 10, "expected_version": ticket["version"]},
    )
    assert r.status_code == 404
