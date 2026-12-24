"""RAD-190 (ADR 0069): estimated against real."""

from datetime import UTC, datetime

import pytest
from httpx import AsyncClient

from tests.conftest import Actor, Clock, Team, new_ticket

API = "/api/v1"
# Estimated hours and real minutes: four times the estimate takes twice the time.
CURVE = [(1, 15), (2, 22), (4, 31), (8, 44), (16, 62)]


@pytest.fixture(autouse=True)
def start(clock: Clock) -> None:
    clock.set(datetime(2026, 12, 1, 9, tzinfo=UTC))


async def move(client: AsyncClient, actor: Actor, key: str, status: str) -> None:
    body: dict[str, object] = {"to_status": status}
    if status == "Done":
        body["resolution"] = "done"
    r = await client.post(f"{API}/tickets/{key}/transitions", headers=actor.headers, json=body)
    assert r.status_code == 200, r.text


async def close(
    client: AsyncClient,
    team: Team,
    clock: Clock,
    hours: float | None,
    minutes: float,
    **more: object,
) -> str:
    """A closed ticket that spent `minutes` in progress and then waited for its review."""
    ticket = await new_ticket(client, team.member, estimate_hours=hours, **more)
    await move(client, team.member, ticket["key"], "In Progress")
    clock.advance(minutes=minutes)
    await move(client, team.member, ticket["key"], "In Review")
    clock.advance(hours=5)
    await move(client, team.member, ticket["key"], "Done")
    return str(ticket["key"])


@pytest.fixture
async def history(client: AsyncClient, board: Team, clock: Clock) -> Team:
    """Ten measured tickets: Backend as the curve says, Legal twice as long."""
    for hours, minutes in CURVE:
        await close(client, board, clock, hours, minutes)
        await close(client, board, clock, hours, minutes * 2, area="Legal")
    return board


async def report(client: AsyncClient, actor: Actor, **params: object) -> dict:
    r = await client.get(
        f"{API}/reports/estimates", headers=actor.headers, params={"project": "PA", **params}
    )
    assert r.status_code == 200, r.text
    return r.json()


async def read(client: AsyncClient, actor: Actor, **params: object) -> dict:
    r = await client.get(
        f"{API}/projects/PA/calibrated-estimate", headers=actor.headers, params=params
    )
    assert r.status_code == 200, r.text
    return r.json()


async def test_the_report_by_area(client: AsyncClient, history: Team, clock: Clock) -> None:
    await close(client, history, clock, 4, 0.2)  # closed in bulk: no time to measure
    await close(client, history, clock, None, 30)
    logged = await close(client, history, clock, 2, 1000, area="Frontend")
    r = await client.post(
        f"{API}/tickets/{logged}/worklogs", headers=history.member.headers, json={"minutes": 30}
    )
    assert r.status_code == 201, r.text

    out = await report(client, history.viewer, by="area")
    assert out["columns"] == [
        "area",
        "tickets",
        "expected_minutes",
        "real_minutes",
        "times_normal",
    ]
    rows = {row["area"]: row for row in out["rows"]}
    assert (rows["Legal"]["tickets"], rows["Backend"]["tickets"]) == (5, 5)
    assert rows["Legal"]["times_normal"] == pytest.approx(1.41, abs=0.02)
    assert rows["Backend"]["times_normal"] == pytest.approx(0.71, abs=0.02)
    assert rows["Frontend"]["real_minutes"] == 30, "what people logged wins over the statuses"
    s = out["summary"]
    assert (s["measured"], s["logged"], s["without_time"], s["without_estimate"]) == (11, 1, 1, 1)
    assert (s["calibration"]["source"], s["calibration"]["tickets"]) == ("project", 11)
    assert [p["hours"] for p in s["calibration"]["sample"]] == [1, 2, 4, 8, 16]
    assert s["minutes_per_hour"] == pytest.approx(11, abs=1)

    by_ticket = await report(client, history.viewer)
    assert by_ticket["columns"][0] == "ticket" and len(by_ticket["rows"]) == 11
    assert (await report(client, history.viewer, by="type"))["rows"][0]["type"] == "task"
    late = await report(client, history.viewer, by="area", **{"from": "2027-01-01"})
    assert late["rows"] == [] and late["summary"]["minutes_per_hour"] is None
    csv = await client.get(
        f"{API}/reports/estimates.csv?project=PA&by=area", headers=history.viewer.headers
    )
    assert csv.text.splitlines()[0] == "area,tickets,expected_minutes,real_minutes,times_normal"


async def test_the_report_says_what_is_wrong(client: AsyncClient, board: Team) -> None:
    h = board.viewer.headers
    r = await client.get(f"{API}/reports/estimates?project=PA&by=assignee", headers=h)
    assert r.status_code == 422 and "Group estimates by" in r.json()["detail"]
    r = await client.get(f"{API}/reports/estimates?project=PA", headers=board.outsider.headers)
    assert r.status_code == 404
    empty = await report(client, board.viewer, by="area")
    assert empty["rows"] == [] and empty["summary"]["calibration"]["source"] == "starting"


async def test_the_worst_cases(client: AsyncClient, history: Team, clock: Clock) -> None:
    key = await close(client, history, clock, 2, 200, title="Forgotten")
    worst = (await report(client, history.viewer, by="area"))["summary"]["worst"]
    assert worst[0]["key"] == key and worst[0]["title"] == "Forgotten"
    assert worst[0]["real_minutes"] == 200 and worst[0]["times_normal"] > 4


async def test_an_estimate_read_with_closed_tickets(client: AsyncClient, history: Team) -> None:
    out = await read(client, history.viewer, hours=4, area="Legal")
    assert (out["source"], out["tickets"]) == ("project", 10)
    assert out["agent_minutes"] == pytest.approx(44, abs=2)
    assert out["similar"] == {
        "by": "area",
        "name": "Legal",
        "tickets": 5,
        "times_normal": pytest.approx(1.41, abs=0.02),
    }
    assert out["suggested_hours"] == 6
    out = await read(client, history.viewer, hours=4, area="Frontend")
    assert out["similar"]["by"] == "type" and out["suggested_hours"] is None

    ticket = await new_ticket(client, history.member, estimate_hours=4, area="Legal")
    r = await client.get(
        f"{API}/tickets/{ticket['key']}/calibrated-estimate", headers=history.viewer.headers
    )
    assert r.json()["suggested_hours"] == 6

    r = await client.get(
        f"{API}/projects/PA/calibrated-estimate?hours=0", headers=history.viewer.headers
    )
    assert r.status_code == 422
    r = await client.get(
        f"{API}/projects/PA/calibrated-estimate?hours=2", headers=history.outsider.headers
    )
    assert r.status_code == 404


async def test_few_tickets_use_the_starting_point(client: AsyncClient, board: Team) -> None:
    out = await read(client, board.viewer, hours=2)
    assert (out["source"], out["tickets"], out["similar"]) == ("starting", 15, None)
    assert (out["agent_minutes"], out["agent_minutes_max"]) == (12, 27)
    ticket = await new_ticket(client, board.member)
    r = await client.get(
        f"{API}/tickets/{ticket['key']}/calibrated-estimate", headers=board.viewer.headers
    )
    assert r.status_code == 422 and "no estimate" in r.json()["detail"]


async def test_another_project_borrows_the_curve(client: AsyncClient, history: Team) -> None:
    r = await client.post(
        f"{API}/projects", headers=history.instance.headers, json={"key": "PB", "name": "B"}
    )
    assert r.status_code == 201
    url = f"{API}/projects/PB/calibrated-estimate?hours=4"
    out = (await client.get(url, headers=history.instance.headers)).json()
    assert (out["source"], out["tickets"], out["similar"]) == ("instance", 10, None)
