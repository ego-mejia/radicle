"""The developer's notebook: add your entries and read them back, only you."""

from httpx import AsyncClient

from tests.conftest import Team

API = "/api/v1/me/notebook"


async def add(client: AsyncClient, headers: dict[str, str], *entries: dict) -> list[dict]:
    r = await client.post(API, headers=headers, json={"entries": list(entries)})
    assert r.status_code == 201, r.text
    return r.json()["items"]


async def test_add_and_read(client: AsyncClient, board: Team) -> None:
    h = board.member.headers
    entry = {
        "text": "  Revisar el PR #553 de Mónica ",
        "due_date": "2026-12-24",
        "links": ["https://github.com/example/radicle/pull/553"],
        "tags": ["#Review", "review"],
        "branch": "fix/board-ipad",
        "source": "mañana revisar el PR de Mónica",
    }
    [review] = await add(client, h, entry)
    [idea] = await add(client, h, {"text": "Idea: plantilla de minuta"})
    [cases] = await add(client, h, {"text": "Casos de prueba", "due_date": "2026-12-21"})
    assert review["text"] == "Revisar el PR #553 de Mónica" and review["tags"] == ["review"]
    assert review["branch"] == "fix/board-ipad" and review["started_at"] is None
    assert review["source"] == entry["source"] and review["closed_at"] is None
    assert idea["branch"] is None and idea["due_date"] is None and idea["links"] == []

    by_due = (await client.get(API, headers=h)).json()
    assert [e["id"] for e in by_due["items"]] == [cases["id"], review["id"], idea["id"]]
    assert by_due["counts"] == {"pending": 3, "closed": 0} and by_due["next_cursor"] is None
    first = (await client.get(API, headers=h, params={"order": "added", "limit": 2})).json()
    assert [e["id"] for e in first["items"]] == [cases["id"], idea["id"]]
    params = {"order": "added", "cursor": first["next_cursor"]}
    rest = await client.get(API, headers=h, params=params)
    assert [e["id"] for e in rest.json()["items"]] == [review["id"]]
    assert (await client.get(API, headers=h, params={"page": "closed"})).json()["items"] == []
    assert (await client.get(f"{API}/{review['id']}", headers=h)).json() == review


async def test_add_errors(client: AsyncClient, board: Team) -> None:
    h = board.member.headers
    for entry, field in [
        ({"text": "   "}, "text"),
        ({"text": "x", "links": ["github.com/x"]}, "links"),
        ({"text": "x", "tags": ["no spaces"]}, "tags"),
        ({"text": "x", "branch": "../main"}, "branch"),
    ]:
        r = await client.post(API, headers=h, json={"entries": [entry]})
        assert r.status_code == 422, (entry, r.text)
        assert r.json()["errors"][0]["field"] == field
    r = await client.post(API, headers=h, json={"entries": [{"text": "x"}] * 21})
    assert r.status_code == 422
    assert (await client.get(API, headers=h)).json()["counts"]["pending"] == 0
    r = await client.get(API, headers=h, params={"cursor": "abc"})
    assert r.status_code == 422 and "next_cursor" in r.json()["detail"]
    r = await client.get(f"{API}/00000000-0000-0000-0000-000000000000", headers=h)
    assert r.status_code == 404 and "not in your notebook" in r.json()["detail"]


async def test_notebook_is_only_yours(client: AsyncClient, board: Team) -> None:
    [mine] = await add(client, board.member.headers, {"text": "Mío"})
    other = board.viewer.headers
    assert (await client.get(API, headers=other)).json()["items"] == []
    assert (await client.get(f"{API}/{mine['id']}", headers=other)).status_code == 404
    async with AsyncClient(transport=client._transport, base_url="http://test") as anonymous:
        assert (await anonymous.get(API)).status_code == 401
        assert (await anonymous.post(API, json={"entries": [{"text": "x"}]})).status_code == 401
