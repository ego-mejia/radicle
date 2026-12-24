"""RAD-212 (ADR 0083): the plan of a milestone, from a draft to what your Claude runs."""

from typing import Any

import pytest
from httpx import AsyncClient

from tests.conftest import Team, new_ticket
from tests.integration.folio_helpers import API, agent_can_write
from tests.integration.test_milestone_waves import link
from tests.integration.test_restricted import restrict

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


async def validate(client: AsyncClient, team: Team, **body: Any) -> dict[str, Any]:
    r = await client.post(f"{PLAN}/validate", headers=team.instance.headers, json=body)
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


async def test_from_a_draft_to_validated(client: AsyncClient, board: Team, eng: str) -> None:
    i, v = board.instance.headers, board.viewer.headers
    await put(client, board, content_md=TEXT)
    plan = await validate(client, board, note="Listo")
    assert plan["state"] == "validated" and plan["draft"] is None and not plan["can_validate"]
    assert "nadie pierda correos" in plan["validated"]["content_md"]
    assert plan["validated_version"]["by"] and plan["validated_version"]["note"] == "Listo"
    assert "nadie pierda correos" in (await seen(client, v))["validated"]["content_md"]
    r = await client.post(f"{PLAN}/validate", headers=i, json={})
    assert r.status_code == 409 and r.json()["type"].endswith("already_validated")

    # A change is a draft again, over the version that still counts.
    plan = await put(client, board, content_md=f"{TEXT}\n2. Con reintentos.")
    assert plan["state"] == "validated" and "reintentos" in plan["draft"]["content_md"]
    assert "reintentos" not in plan["validated"]["content_md"]
    assert {"added", "equal"} == {c["op"] for c in plan["changes"]}
    assert (await seen(client, v))["draft"] is None
    plan = await validate(client, board)
    assert [h["number"] for h in plan["history"]] == [2, 1]


async def test_an_agent_writes_it_and_a_person_validates_it(
    client: AsyncClient, board: Team, eng: str
) -> None:
    await agent_can_write(client, board, "eng")
    a = board.agent.headers
    body = {"content_md": TEXT, "language": "es", "send": True, "note": "Primera versión"}
    r = await client.put(PLAN, headers=a, json=body)
    assert r.status_code == 422 and "owner" in r.text, "a page belongs to a person"
    r = await client.put(PLAN, headers=a, json=body | {"owner": "nadie"})
    assert r.status_code == 422 and "@nadie" in r.json()["detail"]
    r = await client.put(PLAN, headers=a, json=body | {"owner": "fernando"})
    assert r.status_code == 200 and r.json()["submission_id"], r.text
    assert r.json()["state"] == "draft" and not r.json()["can_validate"]
    r = await client.post(f"{PLAN}/validate", headers=a, json={})
    assert r.status_code == 403 and r.json()["type"].endswith("validate_in_app")
    plan = await seen(client, board.instance.headers)
    assert plan["can_validate"] and plan["submission_id"]
    assert plan["draft"]["note"] == "Primera versión"
    plan = await validate(client, board)
    assert plan["state"] == "validated" and plan["submission_id"] is None
    version = plan["validated_version"]
    assert version["by"] != version["author"] and version["note"] == "Primera versión"


async def test_what_was_sent_before_a_change_no_longer_waits(
    client: AsyncClient, board: Team, eng: str
) -> None:
    sent = await put(client, board, content_md=TEXT, send=True)
    assert sent["submission_id"]
    await put(client, board, content_md=f"{TEXT}\n2. Otra.")
    plan = await validate(client, board)
    assert "Otra" in plan["validated"]["content_md"] and plan["submission_id"] is None


async def test_the_prompt_lists_what_is_left(client: AsyncClient, board: Team, eng: str) -> None:
    m = board.member
    first = await new_ticket(client, m, title="La cola", milestone="V1", agent_minutes=20)
    second = await new_ticket(client, m, title="Los avisos", milestone="V1")
    await link(client, board, first["key"], second["key"])
    secret = await new_ticket(client, m, title="Contraseña vieja", milestone="V1")
    level = {"name": "Legal confidencial", "include_participants": False}
    url = "/api/v1/projects/PA/security-levels"
    assert (await client.post(url, headers=board.admin.headers, json=level)).status_code == 201
    assert (await restrict(client, board, secret["key"])).status_code == 200
    await put(client, board, content_md=TEXT)
    url = f"{PLAN}/prompt"
    r = await client.get(url, headers=board.instance.headers)
    assert r.status_code == 409 and r.json()["type"].endswith("plan_not_validated")
    await validate(client, board)
    text = (await client.get(f"{url}?language=es", headers=board.viewer.headers)).json()["prompt"]
    assert text.startswith("Ejecuta el plan del milestone V1, del proyecto PA")
    assert "Contraseña" not in text and secret["key"] not in text
    assert "Ola 1 (en curso, ~20 min" in text and f"- {first['key']} La cola [" in text
    assert f"- {second['key']} Los avisos [" in text and f"espera a {first['key']}]" in text
    assert 'get_milestone_plan(project="PA", milestone="V1")' in text
    r = await client.get(url, headers=board.viewer.headers)
    assert r.json()["prompt"].startswith("Carry out the plan of the milestone V1")
    r = await client.get(url, headers=board.outsider.headers)
    assert r.status_code == 404 and r.json()["type"].endswith("milestone_not_found")


async def test_a_page_that_already_exists(client: AsyncClient, board: Team, eng: str) -> None:
    i = board.instance.headers
    new = {"space": "eng", "kind": "page", "title": "Ideas de V1"}
    node = (await client.post(f"{API}/nodes", headers=i, json=new)).json()["id"]
    r = await client.put(f"{PLAN}/page", headers=i, json={"node_id": node})
    assert r.status_code == 200 and r.json()["page"]["id"] == node, r.text
    # One page, one plan.
    await client.post("/api/v1/projects/PA/milestones", headers=i, json={"name": "V9"})
    r = await client.put(f"{API}/plans/PA/V9/page", headers=i, json={"node_id": node})
    assert r.status_code == 409 and r.json()["type"].endswith("plan_elsewhere")
    folder = {"space": "eng", "kind": "folder", "title": "Carpeta"}
    folder = (await client.post(f"{API}/nodes", headers=i, json=folder)).json()
    r = await client.put(f"{PLAN}/page", headers=i, json={"node_id": folder["id"]})
    assert r.status_code == 422, r.text
    # Untied, or in the trash, there is no plan; the page is still a page.
    assert (await client.delete(f"{PLAN}/page", headers=i)).status_code == 204
    assert (await seen(client, i))["state"] == "none"
    assert (await client.get(f"{API}/nodes/{node}", headers=i)).status_code == 200
    await client.put(f"{PLAN}/page", headers=i, json={"node_id": node})
    assert (await client.delete(f"{API}/nodes/{node}", headers=i)).status_code < 300
    assert (await seen(client, i))["state"] == "none"
    assert (await put(client, board))["page"]["id"] != node


async def test_who_may_validate_it(client: AsyncClient, board: Team, eng: str) -> None:
    i, url = board.instance.headers, f"{PLAN}/validate"
    assert (await client.delete(f"{PLAN}/page", headers=board.viewer.headers)).status_code == 403
    r = await client.post(url, headers=i, json={})
    assert r.status_code == 404 and r.json()["type"].endswith("plan_not_found")
    # Not with a token, even of who may: their Claude has it.
    r = await client.post(url, headers=board.admin.headers, json={})
    assert r.status_code == 403 and r.json()["type"].endswith("validate_in_app")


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
