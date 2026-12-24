"""The runs of the flows and what they take (RAD-197, ADR 0073)."""

from datetime import timedelta
from typing import Any

import pytest
from httpx import AsyncClient
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from radicle.docket.db.models import FlowRun, utcnow
from tests.conftest import Actor, Team, new_ticket
from tests.integration.test_flow_runs import FLOW, publish_flow
from tests.integration.test_restricted import restrict

API = "/api/v1"
IN_PA = {"project": "PA"}


@pytest.fixture(autouse=True)
async def flow(client: AsyncClient, board: Team) -> None:
    await publish_flow(client, board, ship_gate="automatic")


async def run(client: AsyncClient, actor: Actor, tokens: int | None = None, **ticket: Any) -> str:
    """A ticket that goes through the whole flow at once."""
    key = str((await new_ticket(client, actor, **ticket))["key"])
    r = await client.post(
        f"{API}/tickets/{key}/flow-runs", headers=actor.headers, json={"flow": FLOW}
    )
    assert r.status_code == 201, r.text
    for body in ({"tokens": tokens}, {"outcome": "Tests pass"}, {"tokens": tokens}):
        url = f"{API}/tickets/{key}/flow-run/finish-step"
        r = await client.post(url, headers=actor.headers, json=body)
        assert r.status_code == 200, r.text
    return key


async def took(db: AsyncSession, minutes: int, *, asking: int = 0) -> None:
    """The newest run worked that long in its first step, after waiting for an answer."""
    found = await db.scalar(select(FlowRun).order_by(FlowRun.created_at.desc()).limit(1))
    assert found is not None
    step, now = found.steps[0], utcnow()
    step.finished_at = now
    step.started_at = now - timedelta(minutes=minutes + asking)
    if asking:
        asked = step.started_at
        answered = asked + timedelta(minutes=asking)
        q = {"question": "?", "asked_at": asked.isoformat(), "answer": "Yes"}
        step.questions = [q | {"answered_at": answered.isoformat()}]
    await db.flush()


async def listed(client: AsyncClient, actor: Actor, **params: Any) -> dict[str, Any]:
    r = await client.get(f"{API}/flow-runs", headers=actor.headers, params=params)
    assert r.status_code == 200, r.text
    return dict(r.json())


async def cost(client: AsyncClient, team: Team, **params: Any) -> dict[str, Any]:
    url = f"{API}/flows/{FLOW}/cost"
    r = await client.get(url, headers=team.viewer.headers, params=IN_PA | params)
    assert r.status_code == 200, r.text
    return dict(r.json())


async def test_each_run_says_what_it_took(
    client: AsyncClient, db: AsyncSession, board: Team
) -> None:
    key = await run(client, board.member, tokens=9_000, title="Pay by card")
    await took(db, 38, asking=600)
    [row] = (await listed(client, board.viewer, flow=FLOW))["items"]
    assert (row["ticket"], row["title"], row["status"]) == (key, "Pay by card", "done")
    # The ten hours it waited for an answer are not its agent's work.
    assert (row["minutes"], row["tokens"]) == (38, 18_000)
    assert row["trigger"]["kind"] == "manual" and row["started_by"] == "luis"
    assert [s["name"] for s in row["stages"]] == ["Build", "Test", "Ship"]
    assert [(s["stage"], s["status"]) for s in row["steps"]] == [
        ("build", "done"),
        ("test", "done"),
        ("ship", "done"),
    ]
    r = await client.get(f"{API}/flow-runs/{row['id']}", headers=board.viewer.headers)
    build, test, _ = r.json()["steps"]
    assert (build["minutes"], build["tokens"]) == (38, 9_000)
    # Told all at once, so nobody knows how long the work was.
    assert (test["minutes"], test["tokens"]) == (None, None)


async def test_the_list_goes_by_pages_and_filters(client: AsyncClient, board: Team) -> None:
    first = await run(client, board.member)
    second = await run(client, board.member)
    key = (await new_ticket(client, board.member))["key"]
    url = f"{API}/tickets/{key}/flow-runs"
    await client.post(url, headers=board.member.headers, json={"flow": FLOW})

    page = await listed(client, board.viewer, project="PA", limit=2)
    assert [r["ticket"] for r in page["items"]] == [key, second]
    assert page["items"][0]["assignee"] == "agent-backend"
    page = await listed(client, board.viewer, project="PA", limit=2, cursor=page["next_cursor"])
    assert [r["ticket"] for r in page["items"]] == [first] and page["next_cursor"] is None
    active = await listed(client, board.viewer, active=True)
    assert [r["ticket"] for r in active["items"]] == [key]
    assert (await listed(client, board.viewer, flow="another"))["items"] == []


async def test_only_the_runs_of_tickets_you_see(
    client: AsyncClient, db: AsyncSession, board: Team
) -> None:
    key = await run(client, board.member, title="SECRETO")
    await took(db, 40)
    assert (await listed(client, board.outsider))["items"] == []
    r = await client.get(f"{API}/flow-runs", headers=board.outsider.headers, params=IN_PA)
    assert r.status_code == 404
    level = {"name": "Legal confidencial", "include_participants": False}
    await client.post(f"{API}/projects/PA/security-levels", headers=board.admin.headers, json=level)
    assert (await restrict(client, board, key)).status_code == 200
    assert (await listed(client, board.viewer))["items"] == []
    assert (await cost(client, board))["basis"] == "none"
    assert len((await listed(client, board.admin))["items"]) == 1


async def test_what_the_next_one_may_cost(
    client: AsyncClient, db: AsyncSession, board: Team
) -> None:
    out = await cost(client, board)
    assert (out["basis"], out["minutes"], out["tokens"]) == ("none", None, None)
    # Before any run, the ticket's own estimate with agents.
    ticket = await new_ticket(client, board.member, agent_minutes=41, agent_minutes_max=91)
    out = await cost(client, board, ticket=ticket["key"])
    assert (out["basis"], out["minutes"], out["minutes_max"]) == ("ticket", 41, 91)

    for minutes, tokens in ((10, 5_000), (30, None), (90, 20_000)):
        await run(client, board.member, tokens=tokens)
        await took(db, minutes)
    out = await cost(client, board, ticket=ticket["key"])
    assert (out["basis"], out["runs"]) == ("runs", 3)
    assert (out["minutes"], out["minutes_max"]) == (30, 90)
    assert (out["tokens"], out["tokens_max"]) == (25_000, 40_000)


async def test_the_limits_of_its_stages_when_nothing_ran(client: AsyncClient, board: Team) -> None:
    stage = {"key": "a", "name": "A", "role": "QA", "budget": {"minutes": 45, "tokens": 60_000}}
    body = {
        "slug": "limits",
        "name": "Limits",
        "project": "PA",
        "definition": {"start": "a", "stages": [stage]},
    }
    r = await client.post(f"{API}/flows", headers=board.member.headers, json=body)
    assert r.status_code == 201, r.text
    r = await client.get(f"{API}/flows/limits/cost", headers=board.viewer.headers, params=IN_PA)
    out = r.json()
    assert (out["basis"], out["minutes"], out["minutes_max"]) == ("budget", None, 45)
    assert out["tokens_max"] == 60_000
    r = await client.get(f"{API}/flows/limits/cost", headers=board.outsider.headers, params=IN_PA)
    assert r.status_code == 404
