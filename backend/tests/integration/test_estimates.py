"""RAD-190 (ADR 0069): estimated against real, Rayo's comment and proposed estimates."""

from datetime import UTC, datetime

import pytest
from httpx import AsyncClient
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from radicle.docket.core import mcp_catalog
from radicle.docket.db.models import EstimateProposal
from radicle.docket.services import builtin_agents
from radicle.folio.mcp import catalog as folio_catalog
from radicle.platform import mcp_tools
from tests.conftest import Actor, Clock, Team, new_ticket, patch_ticket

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


# --- Rayo -------------------------------------------------------------------------------


async def turn_on(
    client: AsyncClient, db: AsyncSession, team: Team, *, member: bool = True
) -> None:
    mcp_tools.register(mcp_catalog.CATALOG)
    mcp_tools.register(folio_catalog.CATALOG)
    catalog = [d for d in builtin_agents.load_catalog() if d.key == "rayo"]
    assert (await builtin_agents.sync(db, catalog)).added == ["rayo"]
    r = await client.patch(
        f"{API}/users/rayo", headers=team.instance.headers, json={"is_active": True}
    )
    assert r.status_code == 200, r.text
    if member:
        r = await client.put(
            f"{API}/projects/PA/members/rayo",
            headers=team.instance.headers,
            json={"role": "member"},
        )
        assert r.status_code == 200, r.text


async def said(client: AsyncClient, team: Team, key: str) -> list[dict]:
    r = await client.get(f"{API}/tickets/{key}/comments", headers=team.viewer.headers)
    return [c for c in r.json()["items"] if c["author"]["handle"] == "rayo"]


async def test_rayo_comments_a_new_ticket(
    client: AsyncClient, board: Team, db: AsyncSession
) -> None:
    before = await new_ticket(client, board.member, estimate_hours=2)
    assert await said(client, board, before["key"]) == [], "off: nobody asked"
    await turn_on(client, db, board)
    ticket = await new_ticket(
        client, board.member, title="Arreglar el menú de la app", estimate_hours=2
    )
    [comment] = await said(client, board, ticket["key"])
    assert comment["body_md"].startswith("Estimado: 2 h. **Con agentes: ~12 min (hasta 27 min).**")
    assert ticket["comments_count"] == 1
    assert await waiting(client, board.member) == []

    plain = await new_ticket(client, board.member)
    assert await said(client, board, plain["key"]) == [], "no estimate, nothing to read"


async def test_rayo_stays_out_of_projects_that_did_not_invite_it(
    client: AsyncClient, board: Team, db: AsyncSession
) -> None:
    await turn_on(client, db, board, member=False)
    ticket = await new_ticket(client, board.member, estimate_hours=2)
    assert ticket["comments_count"] == 0


async def test_rayo_proposes_when_tickets_like_it_take_longer(
    client: AsyncClient, history: Team, db: AsyncSession
) -> None:
    await turn_on(client, db, history)
    ticket = await new_ticket(
        client,
        history.member,
        title="Fix the terms of the contract",
        estimate_hours=4,
        area="Legal",
    )
    [comment] = await said(client, history, ticket["key"])
    assert (
        "Legal tickets took 1.4 times what is normal (5 closed), so I proposed 6 h in To"
        in (comment["body_md"])
    )
    assert ticket["estimate_hours"] == 4, "the ticket keeps its own until a person decides"
    [w] = await waiting(client, history.member)
    assert (w["ticket"], w["from_hours"], w["to_hours"]) == (ticket["key"], 4, 6)
    assert w["proposed_by"] == "rayo" and w["reason"].startswith("In PA, Legal tickets took 1.4")


# --- proposals --------------------------------------------------------------------------


async def waiting(client: AsyncClient, actor: Actor) -> list[dict]:
    r = await client.get(f"{API}/estimate-proposals", headers=actor.headers)
    assert r.status_code == 200, r.text
    return r.json()


async def propose(client: AsyncClient, actor: Actor, key: str, hours: float, why: str = "Why"):  # type: ignore[no-untyped-def]
    return await client.post(
        f"{API}/tickets/{key}/estimate-proposal",
        headers=actor.headers,
        json={"estimate_hours": hours, "reason": why},
    )


async def decide(client: AsyncClient, actor: Actor, key: str, approve: bool):  # type: ignore[no-untyped-def]
    return await client.post(
        f"{API}/tickets/{key}/estimate-proposal/decide",
        headers=actor.headers,
        json={"approve": approve},
    )


async def test_a_person_approves_a_new_estimate(client: AsyncClient, board: Team) -> None:
    key = (await new_ticket(client, board.member, estimate_hours=2))["key"]
    r = await propose(client, board.agent, key, 8, "Docs took 4 times as long.")
    assert r.status_code == 201, r.text
    assert (r.json()["agent_minutes"], r.json()["agent_minutes_max"]) == (25, 56)
    r = await propose(client, board.agent, key, 6, "Better.")
    assert r.status_code == 201
    [w] = await waiting(client, board.member)
    assert (w["to_hours"], w["reason"]) == (6, "Better."), "the newest replaces the one waiting"
    # Only people who can edit the ticket are asked, and only people decide.
    assert await waiting(client, board.viewer) == await waiting(client, board.agent) == []
    assert (await decide(client, board.viewer, key, True)).status_code == 403
    r = await decide(client, board.agent, key, True)
    assert r.status_code == 403 and "Only a person" in r.json()["detail"]

    r = await decide(client, board.member, key, True)
    assert r.status_code == 200 and r.json()["status"] == "approved"
    ticket = (await client.get(f"{API}/tickets/{key}", headers=board.viewer.headers)).json()
    assert (ticket["estimate_hours"], ticket["agent_minutes"]) == (6, 22)
    events = (
        await client.get(f"{API}/tickets/{key}/history", headers=board.viewer.headers)
    ).json()["items"]
    changed = next(e for e in events if e["field"] == "estimate_hours")
    assert changed["actor"]["handle"] == "luis" and changed["new_value"] == 6
    assert await waiting(client, board.member) == []
    assert (await decide(client, board.member, key, True)).status_code == 404


async def test_a_rejected_estimate_is_not_asked_again(client: AsyncClient, board: Team) -> None:
    key = (await new_ticket(client, board.member, estimate_hours=2))["key"]
    await propose(client, board.agent, key, 4)
    r = await decide(client, board.member, key, False)
    assert r.json()["status"] == "rejected"
    ticket = (await client.get(f"{API}/tickets/{key}", headers=board.viewer.headers)).json()
    assert ticket["estimate_hours"] == 2
    r = await propose(client, board.agent, key, 4)
    assert r.status_code == 409 and "already rejected" in r.json()["detail"]
    assert (await propose(client, board.agent, key, 3)).status_code == 201


async def test_a_proposal_that_is_late(
    client: AsyncClient, board: Team, clock: Clock, db: AsyncSession
) -> None:
    key = (await new_ticket(client, board.member, estimate_hours=2))["key"]
    await propose(client, board.agent, key, 4)
    await patch_ticket(client, board.member, key, estimate_hours=3)
    assert await waiting(client, board.member) == [], "someone changed the estimate first"
    r = await decide(client, board.member, key, True)
    assert r.status_code == 409 and "changed after" in r.json()["detail"]
    await propose(client, board.agent, key, 4)
    await move(client, board.member, key, "In Progress")
    await move(client, board.member, key, "In Review")
    await move(client, board.member, key, "Done")
    assert await waiting(client, board.member) == [], "closed"
    assert (await propose(client, board.agent, key, 5)).status_code == 409
    assert len(list(await db.scalars(select(EstimateProposal)))) == 1


async def test_who_and_what_can_be_proposed(client: AsyncClient, board: Team) -> None:
    key = (await new_ticket(client, board.member, estimate_hours=2))["key"]
    assert (await propose(client, board.viewer, key, 4)).status_code == 403
    assert (await propose(client, board.outsider, key, 4)).status_code == 404
    assert (await propose(client, board.agent, key, 0)).status_code == 422
    assert (await propose(client, board.agent, key, 4, "  ")).status_code == 422
    r = await propose(client, board.agent, key, 2)
    assert r.status_code == 409 and "already at 2 h" in r.json()["detail"]
    assert (await decide(client, board.member, key, True)).status_code == 404
