"""Flow runs (RAD-114): the engine records steps and moves on what the agent reports."""

from typing import Any

import pytest
from httpx import AsyncClient
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from radicle.docket.db.models import TicketEvent, User
from radicle.docket.services import flow_runs
from radicle.platform.errors import Conflict, Forbidden, NotFound
from tests.conftest import Team, new_ticket

FLOW = "build-and-test"


def definition(ship_gate: str = "human", builder: str = "@agent-backend") -> dict[str, Any]:
    """Build, test (back to build once when tests fail), ship."""
    who = {"agent": builder[1:]} if builder.startswith("@") else {"role": builder}
    return {
        "start": "build",
        "stages": [
            {"key": "build", "name": "Build", **who},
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
