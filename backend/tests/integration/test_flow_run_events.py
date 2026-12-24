"""Flow runs with people (RAD-114): questions, what waits for whom, and the outbox events
that wake the next agent."""

import json

import httpx
import pytest
from httpx import AsyncClient
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from radicle.docket.db.models import FlowRunStatus, FlowStepStatus
from radicle.docket.services import flow_runs
from radicle.platform.db.models import Notification, User
from radicle.platform.errors import Forbidden, ValidationFailed
from radicle.platform.services import safe_fetch
from tests.conftest import Team, new_ticket, run_jobs
from tests.integration.test_flow_runs import FLOW, add_qa, publish_flow, user


async def waiting(db: AsyncSession, handle: str) -> list[tuple[str, str]]:
    return [
        (w.view.key, w.step.status.value)
        for w in await flow_runs.waiting_for(db, await user(db, handle))
    ]


async def test_an_agent_asks_a_person_and_goes_on(
    client: AsyncClient, board: Team, db: AsyncSession
) -> None:
    await publish_flow(client, board)
    key = (await new_ticket(client, board.member))["key"]
    backend, luis = await user(db, "agent-backend"), await user(db, "luis")
    await flow_runs.start_run(db, backend, key, FLOW)
    with pytest.raises(ValidationFailed):
        await flow_runs.ask_human(db, backend, key, "  ")
    view = await flow_runs.ask_human(db, backend, key, "Postgres or SQLite?")
    assert view.run.steps[0].status is FlowStepStatus.asking
    # It waits for the people of PA, never for an agent or a viewer.
    assert await waiting(db, "luis") == [(key, "asking")] == await waiting(db, "ana")
    assert await waiting(db, "vera") == [] == await waiting(db, "agent-backend")
    with pytest.raises(Forbidden):
        await flow_runs.answer(db, backend, key, "Postgres")
    with pytest.raises(ValidationFailed):
        await flow_runs.answer(db, luis, key, "")
    view = await flow_runs.answer(db, luis, key, "Postgres")
    [q] = view.run.steps[0].questions
    assert (q["question"], q["answer"], q["answered_by"]) == (
        "Postgres or SQLite?",
        "Postgres",
        "luis",
    )
    assert view.run.steps[0].status is FlowStepStatus.running and await waiting(db, "luis") == []

    view = await flow_runs.cancel(db, luis, key)
    assert view.run.status is FlowRunStatus.cancelled
    assert view.run.steps[0].status is FlowStepStatus.cancelled
    with pytest.raises(Forbidden):  # viewers can't cancel
        await flow_runs.cancel(db, await user(db, "vera"), key)


async def test_reviews_wait_for_other_agents_and_approvals_for_people(
    client: AsyncClient, board: Team, db: AsyncSession
) -> None:
    await publish_flow(client, board, build_gate="agent")
    await add_qa(client, board)
    key = (await new_ticket(client, board.member))["key"]
    backend, qa, luis = [await user(db, h) for h in ("agent-backend", "agent-qa", "luis")]
    await flow_runs.start_run(db, backend, key, FLOW)
    await flow_runs.finish_step(db, backend, key)
    assert await waiting(db, "agent-qa") == [(key, "review")] == await waiting(db, "luis")
    assert await waiting(db, "agent-backend") == [] == await waiting(db, "olga")
    await flow_runs.decide(db, qa, key, approve=True)
    await flow_runs.finish_step(db, qa, key, outcome="Tests pass")
    await flow_runs.finish_step(db, luis, key)
    assert await waiting(db, "ana") == [(key, "approval")]
    assert await waiting(db, "luis") == [] == await waiting(db, "agent-qa")
    # The reviewer is the next stage's agent; the approvers are PA's admins.
    await run_jobs(db)
    notes = await db.execute(
        select(User.handle, Notification.params["variant"].astext)
        .join(User, User.id == Notification.user_id)
        .where(Notification.link == "/approvals")
    )
    assert {tuple(n) for n in notes.all()} == {
        ("agent-qa", "review"),
        ("ana", "approval"),
        ("fernando", "approval"),
    }


@pytest.fixture
def received(monkeypatch: pytest.MonkeyPatch) -> list[httpx.Request]:
    got: list[httpx.Request] = []

    def answer(request: httpx.Request) -> httpx.Response:
        got.append(request)
        return httpx.Response(200)

    monkeypatch.setattr(safe_fetch, "transport", httpx.MockTransport(answer))
    return got


async def test_the_outbox_wakes_the_next_agent_and_tells_webhooks(
    client: AsyncClient, board: Team, db: AsyncSession, received: list[httpx.Request]
) -> None:
    hook = {"name": "CI", "url": "https://93.184.216.34/radicle", "events": ["flow.step_ready"]}
    r = await client.post("/api/v1/webhooks", headers=board.instance.headers, json=hook)
    assert r.status_code == 201, r.text
    await publish_flow(client, board, ship_gate="automatic")
    await add_qa(client, board)
    key = (await new_ticket(client, board.member))["key"]
    backend, qa = await user(db, "agent-backend"), await user(db, "agent-qa")
    await flow_runs.start_run(db, await user(db, "luis"), key, FLOW)
    await flow_runs.finish_step(db, backend, key)
    await flow_runs.finish_step(db, qa, key, outcome="Tests pass")  # Ship: nobody has Release
    await run_jobs(db)

    notes = await db.scalars(select(Notification).order_by(Notification.created_at))
    told = [(n.user_id, n.params.get("variant"), n.link) for n in notes]
    ana = (await user(db, "ana")).id
    assert (backend.id, "ready", f"/t/{key}") in told and (qa.id, "ready", f"/t/{key}") in told
    assert (ana, "unassigned", f"/t/{key}") in told
    sent = [json.loads(r.content) for r in received]
    assert [d["data"]["stage"]["key"] for d in sent] == ["build", "test", "ship"]
    assert sent[1]["data"]["assignee"] == "agent-qa" and sent[1]["data"]["ticket"]["key"] == key
    assert sent[2]["data"]["assignee"] is None
