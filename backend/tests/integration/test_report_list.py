"""RAD-192: the list of reports, and the closed tickets that still have none."""

from typing import Any

from httpx import AsyncClient
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

from tests.conftest import Actor, Team
from tests.integration.folio_helpers import API
from tests.integration.test_folio_reports import TICKET, WEEK, approve
from tests.integration.test_folio_reports import eng as eng


async def listed(client: AsyncClient, actor: Actor, project: str = "PA") -> dict[str, Any]:
    r = await client.get(f"{API}/reports", headers=actor.headers, params={"project": project})
    assert r.status_code == 200, r.text
    found: dict[str, Any] = r.json()
    return found


async def test_the_reports_there_are(client: AsyncClient, board: Team, eng: str) -> None:
    i = board.instance
    r = await client.post(eng, headers=i.headers, json=WEEK)
    assert (await listed(client, board.viewer))["items"] == []
    [waiting] = (await listed(client, i))["waiting"]
    assert (waiting["title"], waiting["space"], waiting["ticket"]) == (WEEK["title"], "eng", None)
    await approve(client, board, r.json()["id"])
    found = await listed(client, board.viewer)
    [report] = found["items"]
    assert report["about"].startswith("Cómo va el proyecto PA, del ") and report["project"] == "PA"
    assert found["project_estimate"]["minutes"] > 0
    assert (await listed(client, board.viewer, "NOPE"))["items"] == []
    assert (await client.get(eng, headers={"Authorization": "Bearer x"})).status_code == 401


async def test_a_closed_ticket_without_one(client: AsyncClient, board: Team, eng: str) -> None:
    i = board.instance.headers
    before = await listed(client, board.viewer)
    assert before["unwritten"] == [{"key": "PA-1", "title": "Emails get lost"}]
    # Reads Docs and is not in the project: no tickets.
    assert (await listed(client, board.outsider))["unwritten"] == []
    node = (await client.post(eng, headers=i, json=TICKET)).json()["node_id"]
    assert (await listed(client, board.viewer))["unwritten"] == [], "it is on its way"
    r = await client.put(f"{API}/nodes/{node}/report", headers=i, json=TICKET | {"title": "X"})
    [waiting] = (await listed(client, board.instance))["waiting"]
    assert (waiting["title"], waiting["ticket"]) == ("X", "PA-1"), "only the last one waits"
    await approve(client, board, r.json()["id"])
    for key, titles in (("pa-1", ["X"]), ("PA-2", [])):
        r = await client.get(eng, headers=board.viewer.headers, params={"ticket": key})
        assert [e["title"] for e in r.json()["items"]] == titles and r.json()["unwritten"] == []


async def test_a_restricted_ticket_is_not_offered(
    client: AsyncClient, board: Team, eng: str, db: AsyncSession
) -> None:
    assert (await listed(client, board.instance))["unwritten"] != []
    await db.execute(
        text(
            "with l as (insert into security_levels (id, project_id, name, include_participants) "
            "select gen_random_uuid(), project_id, 'Secret', true from tickets where number = 1 "
            "returning id) update tickets set security_level_id = (select id from l) "
            "where number = 1"
        )
    )
    assert (await listed(client, board.instance))["unwritten"] == []
    r = await client.post(eng, headers=board.instance.headers, json=TICKET)
    assert r.status_code in (404, 422), r.text
