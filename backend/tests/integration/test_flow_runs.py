"""Flow runs (RAD-114): the engine records steps and moves on what the agent reports."""

from typing import Any

import pytest
from httpx import AsyncClient
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from radicle.docket.db.models import FlowRunStatus, FlowStepStatus, TicketEvent, User
from radicle.docket.services import flow_runs
from radicle.platform.errors import Conflict, Forbidden, NotFound, ValidationFailed
from tests.conftest import Actor, Team, new_agent, new_ticket

FLOW = "build-and-test"


def definition(
    ship_gate: str = "human", builder: str = "@agent-backend", build_gate: str = "automatic"
) -> dict[str, Any]:
    """Build, test (back to build once when tests fail), ship."""
    who = {"agent": builder[1:]} if builder.startswith("@") else {"role": builder}
    return {
        "start": "build",
        "stages": [
            {"key": "build", "name": "Build", "gate": build_gate, **who},
            {"key": "test", "name": "Test", "role": "QA", "ports": {"out": ["pass", "fail"]}},
            {"key": "ship", "name": "Ship", "role": "Release", "gate": ship_gate},
        ],
        "edges": [
            {"from": "build", "to": "test"},
            {"from": "test", "to": "ship", "port": "pass", "when": "Tests pass"},
            {"from": "test", "to": "build", "port": "fail", "when": "Tests fail", "max_loops": 1},
        ],
    }


async def publish_flow(
    client: AsyncClient, team: Team, slug: str = FLOW, *, publish: bool = True, **shape: str
) -> None:
    body = {"slug": slug, "name": slug.title(), "project": "PA", "definition": definition(**shape)}
    r = await client.post("/api/v1/flows", headers=team.member.headers, json=body)
    assert r.status_code == 201, r.text
    if publish:
        url = f"/api/v1/flows/{slug}/versions/1/publish"
        r = await client.post(url, headers=team.admin.headers, params={"project": "PA"})
        assert r.status_code == 200, r.text


async def add_qa(client: AsyncClient, team: Team) -> Actor:
    """agent-qa, a member of PA whose profile says QA."""
    qa = await new_agent(client, team.instance, "agent-qa")
    r = await client.patch(
        "/api/v1/agents/agent-qa", headers=team.instance.headers, json={"role": "QA"}
    )
    assert r.status_code == 200, r.text
    r = await client.put(
        "/api/v1/projects/PA/members/agent-qa",
        headers=team.instance.headers,
        json={"role": "member"},
    )
    assert r.status_code == 200, r.text
    return qa


async def user(db: AsyncSession, handle: str) -> User:
    found = await db.scalar(select(User).where(User.handle == handle))
    assert found is not None
    return found


def steps(view: flow_runs.RunView) -> list[tuple[str, str, str | None]]:
    return [
        (s.stage, s.status.value, s.assignee.handle if s.assignee else None) for s in view.run.steps
    ]


async def test_a_run_starts_with_the_stage_agent(
    client: AsyncClient, board: Team, db: AsyncSession
) -> None:
    await publish_flow(client, board)
    key = (await new_ticket(client, board.member, assignee="luis"))["key"]
    backend = await user(db, "agent-backend")
    view = await flow_runs.start_run(db, backend, key, FLOW)
    assert steps(view) == [("build", "ready", "agent-backend")]
    assert view.run.stage == "build" and view.current is view.run.steps[0]
    assert view.flow.slug == FLOW and view.key == key

    runs = await flow_runs.list_runs(db, await user(db, "vera"), key)
    assert [(r.run.status.value, len(r.run.steps)) for r in runs] == [("active", 1)]
    # The ticket's history says who moved it to the agent.
    moved = await db.execute(
        select(TicketEvent.old_value, TicketEvent.new_value).where(
            TicketEvent.field == "assignee", TicketEvent.ticket_id == view.run.ticket_id
        )
    )
    assert [tuple(m) for m in moved.all()] == [("luis", "agent-backend")]


async def test_start_run_errors_and_permissions(
    client: AsyncClient, board: Team, db: AsyncSession
) -> None:
    await publish_flow(client, board, publish=False)
    key = (await new_ticket(client, board.member))["key"]
    backend = await user(db, "agent-backend")
    with pytest.raises(Conflict) as draft:
        await flow_runs.start_run(db, backend, key, FLOW)
    assert draft.value.code == "flow_not_published"
    url = f"/api/v1/flows/{FLOW}/versions/1/publish"
    r = await client.post(url, headers=board.admin.headers, params={"project": "PA"})
    assert r.status_code == 200, r.text
    with pytest.raises(NotFound):
        await flow_runs.start_run(db, backend, key, "no-such-flow")

    with pytest.raises(Forbidden):  # a viewer reads runs but does not start them
        await flow_runs.start_run(db, await user(db, "vera"), key, FLOW)
    with pytest.raises(NotFound):
        await flow_runs.list_runs(db, await user(db, "olga"), key)
    await flow_runs.start_run(db, backend, key, FLOW)
    with pytest.raises(Conflict) as busy:
        await flow_runs.start_run(db, backend, key, FLOW)
    assert busy.value.code == "flow_run_active"


async def test_a_run_advances_branches_and_waits_for_a_person(
    client: AsyncClient, board: Team, db: AsyncSession
) -> None:
    await publish_flow(client, board)
    await add_qa(client, board)
    key = (await new_ticket(client, board.member, assignee="luis"))["key"]
    backend, qa, luis = [await user(db, h) for h in ("agent-backend", "agent-qa", "luis")]

    view = await flow_runs.start_run(db, backend, key, FLOW)
    assert steps(view) == [("build", "ready", "agent-backend")]
    assert view.run.stage == "build" and view.outcomes() == ["out"]
    view = await flow_runs.start_step(db, backend, key)
    assert view.run.steps[0].status is FlowStepStatus.running
    view = await flow_runs.finish_step(db, backend, key, summary="PR #12")
    # Automatic gate: build is done and test opens for the agent with the QA role.
    assert steps(view)[-2:] == [("build", "done", "agent-backend"), ("test", "ready", "agent-qa")]
    assert view.outcomes() == ["Tests pass", "Tests fail"]

    # Tests in red go back to build, once; the second time the loop limit says no.
    view = await flow_runs.finish_step(db, qa, key, outcome="tests fail")
    assert steps(view)[-1] == ("build", "ready", "agent-backend")
    await flow_runs.finish_step(db, backend, key)
    with pytest.raises(Conflict) as loop:
        await flow_runs.finish_step(db, qa, key, outcome="fail")
    assert loop.value.code == "flow_loop_limit"

    # Nobody has the Release role: the ticket is left unassigned, with a notice.
    view = await flow_runs.finish_step(db, qa, key, outcome="pass", summary="All green")
    ship = view.run.steps[-1]
    assert (ship.stage, ship.assignee_id) == ("ship", None) and "Release" in ship.notice
    # A person may take it; its human gate then waits for an approval.
    view = await flow_runs.start_step(db, luis, key)
    view = await flow_runs.finish_step(db, luis, key, summary="Released")
    assert steps(view)[-1] == ("ship", "approval", "luis")
    assert view.run.status is FlowRunStatus.active and view.current is ship

    runs = await flow_runs.list_runs(db, await user(db, "vera"), key)
    assert [len(r.run.steps) for r in runs] == [5]
    moves = await db.scalars(
        select(TicketEvent.new_value)
        .where(TicketEvent.field == "assignee", TicketEvent.ticket_id == view.run.ticket_id)
        .order_by(TicketEvent.id)
    )
    assert list(moves)[-6:] == [
        "agent-backend",
        "agent-qa",
        "agent-backend",
        "agent-qa",
        None,
        "luis",
    ]


async def test_a_final_automatic_stage_ends_the_run(
    client: AsyncClient, board: Team, db: AsyncSession
) -> None:
    await publish_flow(client, board, ship_gate="automatic")
    await add_qa(client, board)
    key = (await new_ticket(client, board.member))["key"]
    backend, qa = await user(db, "agent-backend"), await user(db, "agent-qa")
    await flow_runs.start_run(db, backend, key, FLOW)
    await flow_runs.finish_step(db, backend, key)
    await flow_runs.finish_step(db, qa, key, outcome="Tests pass")
    view = await flow_runs.finish_step(db, await user(db, "luis"), key, outcome="ignored")
    assert view.run.status is FlowRunStatus.done and view.run.stage is None
    assert view.current is None and view.outcomes() == []
    # The ticket can run a flow again.
    view = await flow_runs.start_run(db, backend, key, FLOW)
    assert len(await flow_runs.list_runs(db, backend, key)) == 2


async def test_step_errors_and_permissions(
    client: AsyncClient, board: Team, db: AsyncSession
) -> None:
    await publish_flow(client, board)
    await add_qa(client, board)
    key = (await new_ticket(client, board.member))["key"]
    backend, qa = await user(db, "agent-backend"), await user(db, "agent-qa")
    with pytest.raises(NotFound) as none:
        await flow_runs.start_step(db, backend, key)
    assert none.value.code == "flow_run_not_found"
    await flow_runs.start_run(db, backend, key, FLOW)
    with pytest.raises(Forbidden) as theirs:  # build is agent-backend's
        await flow_runs.start_step(db, qa, key)
    assert theirs.value.code == "flow_step_not_yours"
    with pytest.raises(Forbidden):  # a viewer reads the run but does not move it
        await flow_runs.start_step(db, await user(db, "vera"), key)
    await flow_runs.start_step(db, backend, key)
    with pytest.raises(Conflict) as state:
        await flow_runs.start_step(db, backend, key)
    assert state.value.code == "flow_step_state"
    await flow_runs.finish_step(db, backend, key)
    with pytest.raises(ValidationFailed) as required:
        await flow_runs.finish_step(db, qa, key)
    assert required.value.code == "flow_outcome_required"
    with pytest.raises(ValidationFailed) as unknown:
        await flow_runs.finish_step(db, qa, key, outcome="maybe")
    assert "Tests pass, Tests fail" in unknown.value.detail


async def test_gates_wait_for_another_agent_or_a_person(
    client: AsyncClient, board: Team, db: AsyncSession
) -> None:
    await publish_flow(client, board, build_gate="agent")
    await add_qa(client, board)
    key = (await new_ticket(client, board.member))["key"]
    names = ("agent-backend", "agent-qa", "luis", "ana", "vera")
    backend, qa, luis, ana, vera = [await user(db, h) for h in names]
    await flow_runs.start_run(db, backend, key, FLOW)
    view = await flow_runs.finish_step(db, backend, key, summary="PR #12")
    assert steps(view) == [("build", "review", "agent-backend")] and view.current

    async def refused(actor: User, code: str) -> None:
        with pytest.raises(Forbidden) as no:
            await flow_runs.decide(db, actor, key, approve=True)
        assert no.value.code == code

    await refused(backend, "flow_gate_own_step")
    # Another agent sends it back: the same stage opens again for its agent.
    view = await flow_runs.decide(db, qa, key, approve=False, note="Add tests")
    assert steps(view) == [
        ("build", "returned", "agent-backend"),
        ("build", "ready", "agent-backend"),
    ]
    assert view.run.steps[0].decision_note == "Add tests"
    await flow_runs.finish_step(db, backend, key)
    view = await flow_runs.decide(db, qa, key, approve=True)
    assert steps(view)[-2:] == [("build", "done", "agent-backend"), ("test", "ready", "agent-qa")]
    assert view.run.steps[1].decided_by is qa

    # The human gate: only a person, other than who delivered it, approves.
    await flow_runs.finish_step(db, qa, key, outcome="Tests pass")
    await flow_runs.finish_step(db, luis, key, summary="Released")
    await refused(qa, "flow_gate_needs_person")
    await refused(luis, "flow_gate_own_step")
    with pytest.raises(Forbidden):
        await flow_runs.decide(db, vera, key, approve=True)
    view = await flow_runs.decide(db, ana, key, approve=True, note="Ship it")
    assert view.run.status is FlowRunStatus.done and view.run.steps[-1].decided_by is ana
