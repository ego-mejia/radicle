"""The developer's notebook: link a ticket, edit and postpone, validate, reopen and delete."""

from httpx import AsyncClient

from tests.conftest import Team, new_ticket
from tests.integration.test_notebook import API, add

MISSING = "00000000-0000-0000-0000-000000000000"


async def test_link_edit_validate_reopen_delete(client: AsyncClient, board: Team) -> None:
    h = board.member.headers
    await new_ticket(client, board.member, title="Revisar el PR de Mónica")
    [review] = await add(client, h, {"text": "Revisar el PR de Mónica", "ticket": "pa-1"})
    assert review["ticket"] == {
        "key": "PA-1",
        "title": "Revisar el PR de Mónica",
        "status": "To Do",
        "category": "todo",
    }
    [cases] = await add(client, h, {"text": "Casos de prueba", "due_date": "2026-12-21"})

    r = await client.patch(
        f"{API}/{cases['id']}", headers=h, json={"due_date": "2026-12-28", "ticket": "PA-1"}
    )
    assert r.status_code == 200, r.text
    assert r.json()["due_date"] == "2026-12-28" and r.json()["ticket"]["key"] == "PA-1"
    r = await client.patch(
        f"{API}/{cases['id']}",
        headers=h,
        json={"ticket": None, "tags": ["qa"], "text": "Casos de Mónica", "branch": "fix/pdf"},
    )
    body = r.json()
    assert body["ticket"] is None and body["tags"] == ["qa"] and body["branch"] == "fix/pdf"
    assert body["text"] == "Casos de Mónica" and body["due_date"] == "2026-12-28"
    r = await client.patch(f"{API}/{cases['id']}", headers=h, json={"due_date": None})
    assert r.json()["due_date"] is None and r.json()["branch"] == "fix/pdf"

    closed = (await client.post(f"{API}/{review['id']}/close", headers=h)).json()
    assert closed["closed_at"] is not None
    again = (await client.post(f"{API}/{review['id']}/close", headers=h)).json()
    assert again["closed_at"] == closed["closed_at"]
    page = (await client.get(API, headers=h, params={"page": "closed"})).json()
    assert [e["id"] for e in page["items"]] == [review["id"]]
    assert page["counts"] == {"pending": 1, "closed": 1}
    reopened = (await client.post(f"{API}/{review['id']}/reopen", headers=h)).json()
    assert reopened["closed_at"] is None and reopened["ticket"]["key"] == "PA-1"

    assert (await client.delete(f"{API}/{cases['id']}", headers=h)).status_code == 204
    assert (await client.get(f"{API}/{cases['id']}", headers=h)).status_code == 404
    assert (await client.get(API, headers=h)).json()["counts"] == {"pending": 1, "closed": 0}


async def test_change_errors(client: AsyncClient, board: Team) -> None:
    h = board.member.headers
    r = await client.post(API, headers=h, json={"entries": [{"text": "x", "ticket": "PA-99"}]})
    assert r.status_code == 404 and r.json()["detail"] == "Ticket PA-99 not found."
    [entry] = await add(client, h, {"text": "Mío"})
    for body, field in [({"text": ""}, "text"), ({"links": ["nope"]}, "links")]:
        r = await client.patch(f"{API}/{entry['id']}", headers=h, json=body)
        assert r.status_code == 422 and r.json()["errors"][0]["field"] == field
    r = await client.patch(f"{API}/{entry['id']}", headers=h, json={"ticket": "PA-7"})
    assert r.status_code == 404 and "PA-7" in r.json()["detail"]
    for method, path in [("PATCH", ""), ("POST", "/close"), ("DELETE", "")]:
        body = {"text": "y"} if method == "PATCH" else None
        r = await client.request(method, f"{API}/{MISSING}{path}", headers=h, json=body)
        assert r.status_code == 404 and "not in your notebook" in r.json()["detail"]


async def test_changes_are_only_yours(client: AsyncClient, board: Team) -> None:
    await new_ticket(client, board.admin, title="Solo del equipo")
    [mine] = await add(client, board.member.headers, {"text": "Mío", "ticket": "PA-1"})
    other = board.viewer.headers
    for method, path in [("PATCH", ""), ("POST", "/close"), ("POST", "/reopen"), ("DELETE", "")]:
        body = {"text": "suyo"} if method == "PATCH" else None
        r = await client.request(method, f"{API}/{mine['id']}{path}", headers=other, json=body)
        assert r.status_code == 404, (method, path, r.text)
    r = await client.post(
        API, headers=board.outsider.headers, json={"entries": [{"text": "x", "ticket": "PA-1"}]}
    )
    assert r.status_code == 404

    # A linked ticket the owner can no longer see drops out of the entry.
    r = await client.delete("/api/v1/projects/PA/members/luis", headers=board.admin.headers)
    assert r.status_code == 204, r.text
    entry = (await client.get(f"{API}/{mine['id']}", headers=board.member.headers)).json()
    assert entry["ticket"] is None and "Solo del equipo" not in str(entry)
    assert entry["text"] == "Mío"
