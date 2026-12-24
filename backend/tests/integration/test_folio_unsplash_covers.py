"""Unsplash photos as covers (RAD-186, ADR 0060): Docs creators search through Radicle; a
picked photo is hotlinked, credited and counted. Unsplash is mocked."""

import httpx
import pytest
from httpx import AsyncClient

from tests.conftest import Team
from tests.integration.folio_helpers import API
from tests.integration.unsplash_helpers import KEY, fake_unsplash

SEARCH = f"{API}/covers/unsplash"


@pytest.fixture
def unsplash_api(monkeypatch: pytest.MonkeyPatch) -> list[httpx.Request]:
    return fake_unsplash(monkeypatch)


async def _turn_on(client: AsyncClient, team: Team, key: str = KEY) -> None:
    r = await client.put(
        "/api/v1/admin/unsplash", headers=team.instance.headers, json={"access_key": key}
    )
    assert r.status_code == 200, r.text


@pytest.fixture
async def space(client: AsyncClient, team: Team) -> str:
    i = team.instance.headers
    await client.post(f"{API}/spaces", headers=i, json={"key": "docs", "name": "Docs"})
    return f"{API}/spaces/docs"


async def test_search_shows_only_once_unsplash_is_on(
    client: AsyncClient, team: Team, unsplash_api: list[httpx.Request]
) -> None:
    i = team.instance.headers
    assert (await client.get(f"{API}/covers", headers=i)).json()["unsplash"] is False
    r = await client.get(SEARCH, headers=i, params={"q": "montañas"})
    assert r.status_code == 409 and "Admin, Integrations" in r.json()["detail"]
    await _turn_on(client, team)
    assert (await client.get(f"{API}/covers", headers=team.member.headers)).json()["unsplash"]
    r = await client.get(SEARCH, headers=i, params={"q": "montañas", "page": 2})
    assert r.status_code == 200, r.text
    first = r.json()["items"][0]
    assert first["id"] == "aa1" and first["author"] == "Mónica Ruiz"
    assert first["thumb_url"].startswith("https://images.unsplash.com/photo-aa1?ixid=abc")
    assert unsplash_api[-1].url.params["page"] == "2"
    r = await client.get(SEARCH, headers=i, params={"q": " "})
    assert r.status_code == 422 and "what to look for" in r.json()["detail"]


async def test_readers_do_not_search_unsplash(client: AsyncClient, team: Team) -> None:
    await _turn_on(client, team)
    r = await client.get(SEARCH, headers=team.member.headers, params={"q": "mar"})
    assert r.status_code == 403


async def test_a_picked_photo_is_hotlinked_credited_and_counted(
    client: AsyncClient, team: Team, space: str, unsplash_api: list[httpx.Request]
) -> None:
    i = team.instance.headers
    await _turn_on(client, team)
    r = await client.patch(space, headers=i, json={"cover": {"unsplash_id": "aa1"}})
    assert r.status_code == 200, r.text
    cover = r.json()["cover"]
    assert cover["kind"] == "unsplash" and cover["color"] == "#26402A"
    assert cover["url"].startswith("https://images.unsplash.com/photo-aa1?ixid=abc")
    assert cover["description"] == "Montañas al amanecer"
    utm = "?utm_source=radicle&utm_medium=referral"
    assert cover["credit"] == {
        "author": "Mónica Ruiz",
        "author_url": f"https://unsplash.com/@monica{utm}",
        "photo_url": f"https://unsplash.com/photos/aa1{utm}",
        "source_url": f"https://unsplash.com/{utm}",
    }
    assert [q.url.path for q in unsplash_api] == ["/photos/aa1", "/photos/aa1/download"]
    seen = await client.get(space, headers=team.member.headers)
    assert seen.json()["cover"]["credit"]["author"] == "Mónica Ruiz"

    page = await client.post(
        f"{API}/nodes", headers=i, json={"space": "docs", "kind": "page", "title": "Guía"}
    )
    r = await client.patch(
        f"{API}/nodes/{page.json()['id']}", headers=i, json={"cover": {"unsplash_id": "aa1"}}
    )
    assert r.json()["cover"]["kind"] == "unsplash"
    r = await client.patch(space, headers=i, json={"cover": {"preset": "gradient-sea"}})
    assert r.json()["cover"]["credit"] is None


async def test_a_pick_says_what_went_wrong(
    client: AsyncClient, team: Team, space: str, unsplash_api: list[httpx.Request]
) -> None:
    i = team.instance.headers
    r = await client.patch(space, headers=i, json={"cover": {"unsplash_id": "aa1"}})
    assert r.status_code == 409
    await _turn_on(client, team)
    r = await client.patch(space, headers=i, json={"cover": {"unsplash_id": "gone"}})
    assert r.status_code == 404 and "Search again" in r.json()["detail"]
    choice = {"unsplash_id": "aa1", "preset": "color-ink"}
    r = await client.patch(space, headers=i, json={"cover": choice})
    assert r.status_code == 422 and "Choose one" in r.json()["detail"]
    await _turn_on(client, team, "wrong-key")
    r = await client.patch(space, headers=i, json={"cover": {"unsplash_id": "aa1"}})
    assert r.status_code == 502 and "rejected the access key" in r.json()["detail"]
    assert (await client.get(space, headers=i)).json()["cover"] is None


async def test_only_space_admins_pick_a_photo_for_the_space(
    client: AsyncClient, team: Team, space: str, unsplash_api: list[httpx.Request]
) -> None:
    await _turn_on(client, team)
    r = await client.patch(
        space, headers=team.member.headers, json={"cover": {"unsplash_id": "aa1"}}
    )
    assert r.status_code == 403
    assert unsplash_api == []
