"""RAD-212 (ADR 0083): the plan of a milestone, from a draft to what your Claude runs."""

from typing import Any

import pytest
from httpx import AsyncClient

from tests.conftest import Team
from tests.integration.folio_helpers import API

PLAN = f"{API}/plans/PA/V1"
TEXT = "## Para qué\n\nPara que nadie pierda correos.\n\n## Olas\n\n## Decisiones\n\n1. Sin cola."


@pytest.fixture
async def eng(client: AsyncClient, board: Team) -> str:
    body = {"key": "eng", "name": "Ingeniería"}
    r = await client.post(f"{API}/spaces", headers=board.instance.headers, json=body)
    assert r.status_code == 201, r.text
    return PLAN


async def put(client: AsyncClient, team: Team, **body: Any) -> dict[str, Any]:
    r = await client.put(PLAN, headers=team.instance.headers, json={"language": "es"} | body)
    assert r.status_code == 200, r.text
    return r.json()


async def seen(client: AsyncClient, headers: dict[str, str]) -> dict[str, Any]:
    r = await client.get(PLAN, headers=headers)
    assert r.status_code == 200, r.text
    return r.json()


async def test_a_draft_is_for_who_writes_it(client: AsyncClient, board: Team, eng: str) -> None:
    i, v = board.instance.headers, board.viewer.headers
    assert (await seen(client, i))["state"] == "none"
    plan = await put(client, board)
    assert plan["state"] == "draft" and plan["page"]["title"] == "Plan de V1"
    text = plan["draft"]["content_md"]
    assert "## Para qué" in text and "::waves{project=PA milestone=V1}" in text
    assert plan["can_write"] and plan["can_validate"] and plan["validated"] is None
    other = await seen(client, v)
    assert other["state"] == "hidden" and other["page"] is None and not other["can_write"]
    again = await client.put(PLAN, headers=i, json={})
    assert again.status_code == 409 and again.json()["type"].endswith("plan_exists")
    plan = await put(client, board, content_md=TEXT, title="Correos")
    assert plan["page"]["title"] == "Correos" and "nadie pierda" in plan["draft"]["content_md"]


async def test_who_may_write_it(client: AsyncClient, board: Team, eng: str) -> None:
    v, o = board.viewer.headers, board.outsider.headers
    r = await client.put(PLAN, headers=v, json={})
    assert r.status_code == 403 and "edit the tickets of PA" in r.json()["detail"]
    for r in (
        await client.get(PLAN, headers=o),
        await client.get(f"{API}/plans/PA/Nada", headers=board.instance.headers),
    ):
        assert r.status_code == 404 and r.json()["type"].endswith("milestone_not_found"), r.text
    await put(client, board)
    r = await client.put(PLAN, headers=board.admin.headers, json={"content_md": "x"})
    assert r.status_code == 403 and r.json()["type"].endswith("plan_hidden"), r.text
    client.cookies.clear()
    assert (await client.get(PLAN)).status_code == 401
