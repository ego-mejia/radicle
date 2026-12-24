"""RAD-196 (ADR 0078): what a person rewrote of what an agent wrote, and the skill versions
that learned from it."""

from typing import Any

import pytest
from httpx import AsyncClient
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

from tests.conftest import Actor, Team, new_ticket, patch_ticket
from tests.integration.folio_helpers import API, agent_can_write, agent_submits, publish

URL = "/api/v1/corrections"
OLD = "La interfaz está desacoplada del dominio."
NEW = "La pantalla y los datos van por separado."
FILES = [{"path": "SKILL.md", "content": "---\nname: clear-writing\n---\n# Clear writing\n"}]


async def found(client: AsyncClient, who: Actor, **params: Any) -> dict[str, Any]:
    r = await client.get(URL, headers=who.headers, params=params)
    assert r.status_code == 200, r.text
    body: dict[str, Any] = r.json()
    return body


async def corrected(client: AsyncClient, team: Team, **fields: Any) -> dict[str, Any]:
    """A ticket an agent writes and the admin rewrites in the app."""
    ticket = await new_ticket(client, team.agent, description_md=OLD, **fields)
    r = await patch_ticket(client, team.instance, ticket["key"], description_md=NEW)
    assert r.status_code == 200, r.text
    return ticket


async def draft(client: AsyncClient, who: Actor) -> None:
    body = {"slug": "clear-writing", "name": "Clear writing", "files": FILES}
    r = await client.post("/api/v1/skills", headers=who.headers, json=body)
    assert r.status_code == 201, r.text


async def submit(
    client: AsyncClient, who: Actor, corrections: list[str], left_out: list[str] | None = None
) -> Any:
    return await client.post(
        "/api/v1/skills/clear-writing/versions/1/submit",
        headers=who.headers,
        json={"corrections": corrections, "left_out": left_out or []},
    )


async def test_a_ticket_an_agent_wrote_and_a_person_changed(
    client: AsyncClient, board: Team
) -> None:
    ticket = await corrected(client, board)
    listing = await found(client, board.instance)
    [one] = listing["items"]
    assert one["kind"] == "ticket" and one["key"] == ticket["key"]
    assert one["link"] == f"/t/{ticket['key']}" and one["by"] == board.instance.handle
    assert one["rewrites"] == [
        {
            "before": "interfaz está desacoplada del dominio.",
            "after": "pantalla y los datos van por separado.",
            "sentence": NEW,
        }
    ]
    assert one["said"] is None and one["used_in"] == []
    assert listing["total"] == 1
    assert listing["estimate"]["tokens_max"] > listing["estimate"]["tokens"] > 0

    # The title too. A second change by the same person is not another correction.
    await patch_ticket(client, board.instance, ticket["key"], title="Separar pantalla y datos")
    await patch_ticket(client, board.instance, ticket["key"], description_md="Van aparte.")
    [title, _] = (await found(client, board.instance))["items"]
    assert (title["rewrites"][0]["before"], title["rewrites"][0]["after"]) == (
        "Ticket",
        "Separar pantalla y datos",
    )


async def test_what_a_persons_own_claude_wrote_counts_and_what_they_wrote_does_not(
    client: AsyncClient, board: Team
) -> None:
    # Through a token it was their Claude who wrote; in the app it was them.
    by_claude = await new_ticket(client, board.member, description_md=OLD)
    by_hand = await new_ticket(client, board.instance, description_md=OLD)
    for ticket in (by_claude, by_hand):
        await patch_ticket(client, board.instance, ticket["key"], description_md=NEW)
    assert [c["key"] for c in (await found(client, board.instance))["items"]] == [by_claude["key"]]

    # And what an agent changes in what another agent wrote is not a person's correction.
    other = await new_ticket(client, board.agent, description_md=OLD)
    await patch_ticket(client, board.member, other["key"], description_md=NEW)
    assert (await found(client, board.instance))["total"] == 1


async def test_only_what_you_can_see(client: AsyncClient, board: Team, db: AsyncSession) -> None:
    await corrected(client, board)
    assert (await found(client, board.viewer))["total"] == 1
    assert (await found(client, board.outsider)) | {"estimate": None} == {
        "total": 0,
        "items": [],
        "estimate": None,
    }
    assert (await client.get(URL, headers={"Authorization": "Bearer nope"})).status_code == 401
    # With a security level it stays out, also for who can see the ticket.
    await db.execute(
        text(
            "with p as (select project_id from tickets limit 1), l as ("
            "insert into security_levels (id, project_id, name, include_participants) "
            "select gen_random_uuid(), project_id, 'Secret', true from p returning id) "
            "update tickets set security_level_id = (select id from l)"
        )
    )
    assert (await found(client, board.instance))["total"] == 0


async def test_how_far_back_and_how_many(
    client: AsyncClient, board: Team, db: AsyncSession
) -> None:
    for title in ("Uno", "Dos", "Tres"):
        await corrected(client, board, title=title)
    listing = await found(client, board.instance, limit=2)
    assert listing["total"] == 3 and [c["title"] for c in listing["items"]] == ["Tres", "Dos"]
    r = await client.get(URL, headers=board.instance.headers, params={"days": 0})
    assert r.status_code == 422


@pytest.fixture
async def eng(client: AsyncClient, team: Team) -> Team:
    body = {"key": "eng", "name": "Ingeniería"}
    r = await client.post(f"{API}/spaces", headers=team.instance.headers, json=body)
    assert r.status_code == 201, r.text
    await agent_can_write(client, team, "eng")
    return team


async def test_a_page_an_agent_wrote_and_a_person_changed(client: AsyncClient, eng: Team) -> None:
    i = eng.instance.headers
    sent = await agent_submits(client, eng, "eng", "Semana 12")
    [waiting] = (await client.get(f"{API}/submissions", headers=i)).json()["items"]
    r = await client.post(f"{API}/submissions/{waiting['id']}/approve", headers=i, json={})
    assert r.status_code == 201, r.text
    page = waiting["node_id"] if "node_id" in waiting else sent["node_id"]
    await publish(client, eng, page, md="# Lo que cambió")
    [one] = (await found(client, eng.instance))["items"]
    assert one["kind"] == "page" and one["title"] == "Semana 12" and one["key"] is None
    assert one["link"].startswith(f"/folio/p/{page}")
    assert [(r["before"], r["after"]) for r in one["rewrites"]] == [("Cambios", "Lo que cambió")]


async def test_a_page_sent_back_with_a_comment(client: AsyncClient, eng: Team) -> None:
    i = eng.instance.headers
    await agent_submits(client, eng, "eng", "Semana 12")
    [waiting] = (await client.get(f"{API}/submissions", headers=i)).json()["items"]
    said = "Empieza por lo que ya puede hacer la gente"
    r = await client.post(
        f"{API}/submissions/{waiting['id']}/reject", headers=i, json={"comment": said}
    )
    assert r.status_code == 200, r.text
    [one] = (await found(client, eng.instance))["items"]
    assert one["kind"] == "review" and one["said"] == said and one["rewrites"] == []
    assert [c["said"] for c in (await found(client, eng.agent))["items"]] == [said]
    assert (await found(client, eng.member))["total"] == 0


async def test_a_skill_version_says_which_corrections_it_learned_from(
    client: AsyncClient, board: Team
) -> None:
    await corrected(client, board)
    [one] = (await found(client, board.agent))["items"]
    await draft(client, board.agent)
    r = await submit(client, board.agent, [one["id"], one["id"]])
    assert r.status_code == 200 and r.json()["corrections"] == 1, r.text

    url = "/api/v1/skills/clear-writing/versions/1/corrections"
    [same] = (await client.get(url, headers=board.instance.headers)).json()
    assert same["id"] == one["id"]
    assert same["used_in"] == [{"skill": "clear-writing", "version": 1, "status": "in_review"}]
    # Who cannot see the ticket only knows how many there were.
    assert (await client.get(url, headers=board.outsider.headers)).json() == []
    r = await client.get("/api/v1/skills/clear-writing", headers=board.outsider.headers)
    assert r.json()["versions"][0]["corrections"] == 1
    r = await client.get(url.replace("/1/", "/9/"), headers=board.instance.headers)
    assert r.status_code == 404

    # Learned: it leaves the list unless asked for.
    assert (await found(client, board.instance))["total"] == 0
    assert (await found(client, board.instance, used=True))["total"] == 1


async def test_a_discarded_version_gives_its_corrections_back(
    client: AsyncClient, board: Team
) -> None:
    await corrected(client, board)
    await corrected(client, board)
    [one, other] = (await found(client, board.agent))["items"]
    await draft(client, board.agent)
    await submit(client, board.agent, [one["id"]], [one["id"], other["id"]])
    # The one it left out is not offered again either.
    assert (await found(client, board.instance))["total"] == 0
    listing = await found(client, board.instance, used=True)
    assert [(c["left_out"], len(c["used_in"])) for c in listing["items"]] == [(False, 1), (True, 0)]
    r = await client.post(
        "/api/v1/skills/clear-writing/versions/1/reject", headers=board.instance.headers
    )
    assert r.status_code == 200, r.text
    assert (await found(client, board.instance))["total"] == 2


async def test_only_corrections_you_can_see(client: AsyncClient, board: Team) -> None:
    await corrected(client, board)
    [one] = (await found(client, board.agent))["items"]
    await draft(client, board.outsider)
    for ids in ([one["id"]], ["ticket:999999"], ["page:nope"], ["other:1"], ["x"]):
        r = await submit(client, board.outsider, ids)
        assert r.status_code == 422 and r.json()["type"].endswith("/unknown_correction"), ids
    r = await submit(client, board.outsider, [], [one["id"]])
    assert r.status_code == 422, r.text
    r = await client.get("/api/v1/skills/clear-writing", headers=board.outsider.headers)
    assert r.json()["latest"]["status"] == "draft"  # nothing was sent
