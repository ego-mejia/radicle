"""What starts a flow (RAD-197, ADR 0073): by hand, on a schedule or from GitHub."""

from datetime import UTC, datetime, timedelta
from typing import Any

import pytest
from httpx import AsyncClient, Response
from sqlalchemy import select, update
from sqlalchemy.ext.asyncio import AsyncSession

from radicle.docket.db.models import FlowRun, FlowTrigger, Ticket, User
from radicle.docket.services import flow_triggers, github_sync
from tests.conftest import Actor, Team, new_ticket, run_jobs
from tests.fake_github_api import TOKEN, FakeGitHubAPI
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


@pytest.fixture
async def gh(monkeypatch: pytest.MonkeyPatch, client: AsyncClient, board: Team) -> FakeGitHubAPI:
    """PA with the flow published and the repo monica/shop connected."""
    await publish_flow(client, board)
    fake = FakeGitHubAPI().install(monkeypatch)
    body = {"name": "shop", "url": "https://github.com/monica/shop"}
    await client.post(f"{API}/projects/PA/repos", headers=board.admin.headers, json=body)
    url = f"{API}/projects/PA/repos/shop/github"
    r = await client.put(url, headers=board.admin.headers, json={"token": TOKEN})
    assert r.status_code == 200, r.text
    return fake


async def put(client: AsyncClient, actor: Actor, **body: Any) -> Response:
    return await client.put(TRIGGER, headers=actor.headers, params=IN_PA, json=body)


async def on(client: AsyncClient, team: Team, kind: str, **more: Any) -> dict[str, Any]:
    body = {"kind": f"github.{kind}", "repo": "monica/shop", "area": "Backend", **more}
    r = await put(client, team.admin, **body)
    assert r.status_code == 200, r.text
    return dict(r.json())


async def read_github(db: AsyncSession) -> None:
    """Read GitHub, tell what changed and start what it starts."""
    await github_sync.sync_every(db)
    await run_jobs(db)


async def started(client: AsyncClient, team: Team, **params: Any) -> list[dict[str, Any]]:
    params = {"project": "PA", "flow": FLOW, **params}
    r = await client.get(f"{API}/flow-runs", headers=team.viewer.headers, params=params)
    assert r.status_code == 200, r.text
    return list(r.json()["items"])


async def problem(client: AsyncClient, team: Team) -> str | None:
    r = await client.get(TRIGGER, headers=team.viewer.headers, params=IN_PA)
    assert r.status_code == 200, r.text
    found: str | None = r.json()["problem"]
    return found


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


async def test_a_push_to_the_branch_leaves_work(
    client: AsyncClient, db: AsyncSession, board: Team, gh: FakeGitHubAPI
) -> None:
    out = await on(client, board, "push", branch="main")
    assert (out["repo"], out["branch"]) == ("monica/shop", "main")
    gh.branches["other"] = "c" * 40
    await read_github(db)
    assert await started(client, board) == []

    gh.branches["main"] = "b" * 40
    await read_github(db)
    [run] = await started(client, board)
    assert run["title"] == "Build-And-Test: main bbbbbbb"
    assert (run["status"], run["stage"], run["assignee"]) == ("active", "build", "agent-backend")
    assert run["trigger"] | {"every": None, "at": None, "number": None} == run["trigger"]
    assert (run["trigger"]["kind"], run["trigger"]["branch"]) == ("github.push", "main")
    assert run["trigger"]["url"].endswith("/monica/shop/commit/" + "b" * 40)
    r = await client.get(f"{API}/tickets/{run['ticket']}", headers=board.member.headers)
    assert "after a push to `main` in monica/shop" in r.json()["description_md"]

    # Another push before anyone took it adds nothing: whoever takes it sees both.
    gh.branches["main"] = "d" * 40
    await read_github(db)
    assert len(await started(client, board)) == 1
    assert await problem(client, board) == "flow_untaken"
    url = f"{API}/tickets/{run['ticket']}/flow-run/start-step"
    assert (await client.post(url, headers=board.agent.headers)).status_code == 200
    gh.branches["main"] = "e" * 40
    await read_github(db)
    assert len(await started(client, board)) == 2
    assert await problem(client, board) is None


async def test_a_pull_request_runs_on_its_ticket(
    client: AsyncClient, db: AsyncSession, board: Team, gh: FakeGitHubAPI
) -> None:
    await on(client, board, "pr_opened")
    key = (await new_ticket(client, board.member, title="Pay by card"))["key"]
    gh.pull(f"Pay by card ({key})", "feat/card")
    gh.pull("Fix *the* <b>cart</b>", "fix/cart")
    await read_github(db)
    new, own = await started(client, board)
    assert (own["ticket"], own["title"], own["trigger"]["number"]) == (key, "Pay by card", 1)
    # One that no ticket is about gets its own, linked to it.
    assert new["title"] == "Build-And-Test: PR #2, Fix *the* <b>cart</b>"
    r = await client.get(f"{API}/tickets/{new['ticket']}/github", headers=board.member.headers)
    assert [i["number"] for i in r.json()["items"]] == [2]

    # Its ticket already runs a flow, so the work of closing it goes apart.
    await on(client, board, "pr_closed")
    gh.close(1, merged=True)
    await read_github(db)
    closed = (await started(client, board))[0]
    assert closed["ticket"] != key and closed["trigger"]["kind"] == "github.pr_closed"


async def test_a_new_issue_runs_on_what_reached_the_inbox(
    client: AsyncClient, db: AsyncSession, board: Team, gh: FakeGitHubAPI
) -> None:
    await on(client, board, "issue_opened")
    gh.issue("The cart loses its coupon")
    await read_github(db)
    [run] = await started(client, board)
    assert run["title"] == "The cart loses its coupon"
    r = await client.get(f"{API}/tickets/{run['ticket']}", headers=board.member.headers)
    assert r.json()["type"] == "draft"


async def test_a_schedule_starts_once_even_if_radicle_was_off(
    client: AsyncClient, db: AsyncSession, board: Team
) -> None:
    await publish_flow(client, board)
    await put(client, board.admin, **MONDAYS)
    await flow_triggers.start_due(db)
    assert await started(client, board) == []
    long_ago = datetime.now(UTC) - timedelta(days=20)
    await db.execute(update(FlowTrigger).values(next_run_at=long_ago))
    db.expire_all()
    await flow_triggers.start_due(db)
    await flow_triggers.start_due(db)
    [run] = await started(client, board)
    assert (run["trigger"]["every"], run["trigger"]["at"]) == ("mon", "09:00")
    r = await client.get(TRIGGER, headers=board.viewer.headers, params=IN_PA)
    assert datetime.fromisoformat(r.json()["next_run_at"]) > datetime.now(UTC)
    assert r.json()["last_run_at"]


async def test_what_stops_it_stays_with_the_trigger(
    client: AsyncClient, db: AsyncSession, board: Team, monkeypatch: pytest.MonkeyPatch
) -> None:
    await publish_flow(client, board)
    await put(client, board.admin, **MONDAYS)

    async def due() -> str | None:
        db.expire_all()
        await db.execute(update(FlowTrigger).values(next_run_at=datetime.now(UTC)))
        await flow_triggers.start_due(db)
        return await problem(client, board)

    before = len(list(await db.scalars(select(Ticket.id))))
    monkeypatch.setattr(flow_triggers, "OPEN_MAX", 0)
    assert await due() == "flow_too_many"
    monkeypatch.undo()
    # It acts as whoever set it, and only while they administer the project.
    member = f"{API}/projects/PA/members/ana"
    await client.put(member, headers=board.instance.headers, json={"role": "member"})
    assert await due() == "insufficient_role"
    await db.execute(update(User).where(User.handle == "ana").values(is_active=False))
    assert await due() == "flow_trigger_owner"
    assert len(list(await db.scalars(select(Ticket.id)))) == before
    assert await db.scalar(select(FlowRun.id)) is None
