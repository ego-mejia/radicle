"""RAD-192 (ADR 0079): a report, from its numbers to an approved page."""

from typing import Any

import pytest
from httpx import AsyncClient

from tests.conftest import Team, new_ticket
from tests.integration.folio_helpers import API
from tests.integration.test_report_numbers import close

WEEK = {
    "title": "PA va a tiempo: 1 de 2 cerrados",
    "answer": "PA va a tiempo: esta semana se cerró 1 de los 2 tickets.",
    "detail_md": "Lo que falta es **PA-2**.",
    "sources": [
        {"number": "1", "what": "cerrados esta semana", "id": "closed"},
        {"number": "2", "what": "tickets en total", "query": "project = PA"},
    ],
    "project": "PA",
    "language": "es",
}
TICKET = {
    "title": "Emails no longer get lost",
    "answer": "Welcome emails arrive again. 40 were lost while the queue was full.",
    "sources": [{"number": "40", "what": "emails lost", "ticket": "PA-1"}],
    "ticket": "PA-1",
}


@pytest.fixture
async def eng(client: AsyncClient, board: Team) -> str:
    body = {"key": "eng", "name": "Ingeniería"}
    await client.post(f"{API}/spaces", headers=board.instance.headers, json=body)
    about = "The queue was full and 40 emails were lost."
    await new_ticket(client, board.member, title="Emails get lost", description_md=about)
    await new_ticket(client, board.member, title="Menu")
    await close(client, board, "PA-1")
    return f"{API}/reports"


async def approve(client: AsyncClient, team: Team, submission: str) -> None:
    url = f"{API}/submissions/{submission}/approve"
    r = await client.post(url, headers=team.instance.headers, json={})
    assert r.status_code == 201, r.text


async def test_a_report_of_a_project(client: AsyncClient, board: Team, eng: str) -> None:
    r = await client.post(eng, headers=board.instance.headers, json=WEEK)
    # Also who can publish waits in To approve: a report is read before it is one.
    assert r.status_code == 201 and r.json()["status"] == "pending", r.text
    node = f"{API}/nodes/{r.json()['node_id']}"
    assert (await client.get(node, headers=board.viewer.headers)).status_code == 404
    await approve(client, board, r.json()["id"])
    said = (await client.get(node, headers=board.viewer.headers)).text
    assert "De dónde sale cada número" in said and "/p/PA/list?q=project%20%3D%20PA" in said
    assert "Cómo va el proyecto PA, del " in said


async def test_the_report_of_a_closed_ticket(client: AsyncClient, board: Team, eng: str) -> None:
    i = board.instance.headers
    r = await client.post(eng, headers=i, json=TICKET)
    assert r.status_code == 201, r.text
    node = r.json()["node_id"]
    again = await client.post(eng, headers=i, json=TICKET)
    assert again.status_code == 409 and node in again.json()["detail"], again.text
    # Writing it again goes over the same page, and only the last one waits.
    r = await client.put(f"{API}/nodes/{node}/report", headers=i, json=TICKET | {"title": "X"})
    assert r.status_code == 200 and r.json()["node_id"] == node, r.text
    await approve(client, board, r.json()["id"])
    links = await client.get(f"{API}/links?ticket=PA-1", headers=board.viewer.headers)
    assert [d["node"]["title"] for d in links.json()["items"]] == ["X"], links.text


async def test_a_wrong_number_never_gets_there(client: AsyncClient, board: Team, eng: str) -> None:
    wrong = WEEK | {
        "detail_md": "Se perdieron 40 correos.",
        "sources": [WEEK["sources"][0] | {"number": "2"}, WEEK["sources"][1]],
    }
    r = await client.post(eng, headers=board.instance.headers, json=wrong)
    assert r.status_code == 422 and r.json()["type"].endswith("/report_numbers"), r.text
    said = {e["field"]: e["message"] for e in r.json()["errors"]}
    assert said["sources.0"] == "You say 2 and closed is 1."
    fields = [e["message"].split()[0] for e in r.json()["errors"] if e["field"] == "text"]
    assert fields == ["1", "40"]
    pending = await client.get(f"{API}/submissions", headers=board.instance.headers)
    assert pending.json()["items"] == [], "nothing was saved"


@pytest.mark.parametrize(
    ("changes", "status", "said"),
    [
        ({"ticket": "PA-2"}, 422, "still open"),
        ({"ticket": "PA-404"}, 422, "not found"),
        ({"project": "PA"}, 422, "Send ticket"),
        ({"ticket": None, "project": "NOPE"}, 422, "not found"),
        ({"owner": "nadie"}, 422, "can't own a page"),
        ({"space": "nope"}, 404, "nope"),
    ],
)
async def test_what_it_needs(
    client: AsyncClient, board: Team, eng: str, changes: dict[str, Any], status: int, said: str
) -> None:
    r = await client.post(eng, headers=board.instance.headers, json=TICKET | changes)
    assert r.status_code == status and said in r.json()["detail"], r.text


async def test_where_it_goes(client: AsyncClient, board: Team, eng: str) -> None:
    i = board.instance.headers
    folder = {"space": "eng", "kind": "folder", "title": "Reportes"}
    parent = (await client.post(f"{API}/nodes", headers=i, json=folder)).json()["id"]
    r = await client.post(eng, headers=i, json=WEEK)
    node = (await client.get(f"{API}/nodes/{r.json()['node_id']}", headers=i)).json()
    assert node["parent_id"] == parent, "the space has a folder for them"
    await approve(client, board, r.json()["id"])
    await client.post(f"{API}/spaces", headers=i, json={"key": "ops", "name": "Ops"})
    r = await client.post(eng, headers=i, json=TICKET)
    assert r.status_code == 201, "with two spaces, the one that has the project's pages"
    other = {"space": "ops", "kind": "page", "title": "Guía"}
    guide = (await client.post(f"{API}/nodes", headers=i, json=other)).json()["id"]
    r = await client.put(f"{API}/nodes/{guide}/report", headers=i, json=WEEK)
    assert r.status_code == 422 and r.json()["type"].endswith("/not_a_report")


async def test_who_can(client: AsyncClient, board: Team, eng: str) -> None:
    r = await client.post(eng, headers={"Authorization": "Bearer x"}, json=WEEK)
    assert r.status_code == 401
    r = await client.post(eng, headers=board.viewer.headers, json=WEEK | {"space": "eng"})
    assert r.status_code == 403, r.text
    r = await client.post(eng, headers=board.viewer.headers, json=WEEK)
    assert r.status_code == 422 and "You can write in: none" in r.json()["detail"]
    sent = await client.post(eng, headers=board.instance.headers, json=WEEK)
    url = f"{API}/nodes/{sent.json()['node_id']}/report"
    r = await client.put(url, headers=board.viewer.headers, json=WEEK)
    assert r.status_code in (403, 404), r.text
    # Reads Docs and is not in the project: no way to write about it.
    r = await client.post(eng, headers=board.outsider.headers, json=WEEK)
    assert r.status_code == 422 and "you can't see it" in r.json()["detail"], r.text
