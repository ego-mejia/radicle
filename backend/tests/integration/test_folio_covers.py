"""Covers of a space and of each page (RAD-186, ADR 0060): a preset from the catalog or an
image uploaded there; space admins choose the space's, page editors the page's."""

import pytest
from httpx import AsyncClient

from tests.conftest import Team
from tests.integration.folio_helpers import API, publish
from tests.integration.test_attachments import png

NO_PHOTO = {"color": None, "description": None, "credit": None}


@pytest.fixture
async def page(client: AsyncClient, team: Team) -> dict:
    i = team.instance.headers
    await client.post(f"{API}/spaces", headers=i, json={"key": "docs", "name": "Docs"})
    r = await client.post(
        f"{API}/nodes", headers=i, json={"space": "docs", "kind": "page", "title": "Guía"}
    )
    return r.json()


async def _upload(client: AsyncClient, team: Team, url: str, name: str, data: bytes) -> dict:
    r = await client.post(url, headers=team.instance.headers, files={"file": (name, data)})
    assert r.status_code == 201, r.text
    return r.json()


async def test_the_catalog_lists_colors_gradients_and_the_gallery(
    client: AsyncClient, team: Team
) -> None:
    r = await client.get(f"{API}/covers", headers=team.member.headers)
    assert r.status_code == 200, r.text
    presets = {p["key"]: p["kind"] for p in r.json()["presets"]}
    assert presets["color-ink"] == "color"
    assert presets["gradient-lime"] == "gradient"
    assert presets["gallery-hills"] == "gallery"
    anonymous = AsyncClient(transport=client._transport, base_url="http://test")
    assert (await anonymous.get(f"{API}/covers")).status_code == 401


async def test_a_page_takes_a_preset_or_its_own_image(
    client: AsyncClient, team: Team, page: dict
) -> None:
    i, url = team.instance.headers, f"{API}/nodes/{page['id']}"
    assert page["cover"] is None
    r = await client.patch(url, headers=i, json={"cover": {"preset": "gradient-lime"}})
    assert r.status_code == 200, r.text
    assert r.json()["cover"] == {
        **NO_PHOTO,
        "kind": "preset",
        "preset": "gradient-lime",
        "url": None,
    }

    image = await _upload(client, team, f"{url}/assets", "portada.png", png(40, 20))
    r = await client.patch(url, headers=i, json={"cover": {"asset_id": image["id"]}})
    assert r.json()["cover"] == {**NO_PHOTO, "kind": "image", "preset": None, "url": image["url"]}
    assert r.json()["cover_asset_id"] == image["id"]

    await publish(client, team, page["id"])
    seen = await client.get(url, headers=team.member.headers)
    assert seen.json()["cover"]["url"] == image["url"]

    # The old field still works, and it clears a preset.
    await client.patch(url, headers=i, json={"cover": {"preset": "color-ink"}})
    r = await client.patch(url, headers=i, json={"cover_asset_id": image["id"]})
    assert r.json()["cover"]["kind"] == "image"
    r = await client.patch(url, headers=i, json={"cover": None})
    assert r.json()["cover"] is None and r.json()["cover_asset_id"] is None


async def test_a_page_cover_says_what_to_fix(client: AsyncClient, team: Team, page: dict) -> None:
    i, url = team.instance.headers, f"{API}/nodes/{page['id']}"
    r = await client.patch(url, headers=i, json={"cover": {"preset": "plaid"}})
    assert r.status_code == 422 and "GET /api/v1/folio/covers" in r.json()["detail"]
    pdf = await _upload(client, team, f"{url}/assets", "spec.pdf", b"%PDF-1.4\n%fake\n")
    r = await client.patch(url, headers=i, json={"cover": {"asset_id": pdf["id"]}})
    assert r.status_code == 422 and "PNG, JPEG" in r.json()["detail"]
    r = await client.patch(
        url, headers=i, json={"cover": {"preset": "color-ink", "asset_id": pdf["id"]}}
    )
    assert r.status_code == 422 and "Choose one" in r.json()["detail"]
    other = await client.post(
        f"{API}/nodes", headers=i, json={"space": "docs", "kind": "page", "title": "Otra"}
    )
    theirs = await _upload(
        client, team, f"{API}/nodes/{other.json()['id']}/assets", "x.png", png(10, 10)
    )
    r = await client.patch(url, headers=i, json={"cover": {"asset_id": theirs["id"]}})
    assert r.status_code == 422 and "Upload it first" in r.json()["detail"]


async def test_readers_do_not_change_a_page_cover(
    client: AsyncClient, team: Team, page: dict
) -> None:
    await publish(client, team, page["id"])
    r = await client.patch(
        f"{API}/nodes/{page['id']}",
        headers=team.member.headers,
        json={"cover": {"preset": "gradient-sea"}},
    )
    assert r.status_code == 403


async def test_the_space_cover_is_a_preset_its_readers_see(
    client: AsyncClient, team: Team, page: dict
) -> None:
    i, url = team.instance.headers, f"{API}/spaces/docs"
    r = await client.patch(url, headers=i, json={"cover": {"preset": "gallery-sea"}})
    assert r.status_code == 200, r.text
    assert r.json()["cover"] == {**NO_PHOTO, "kind": "preset", "preset": "gallery-sea", "url": None}
    seen = await client.get(url, headers=team.member.headers)
    assert seen.json()["cover"]["preset"] == "gallery-sea"
    r = await client.patch(url, headers=i, json={"name": "Docs y guías"})
    assert r.json()["cover"]["preset"] == "gallery-sea"
    r = await client.patch(url, headers=i, json={"cover": None})
    assert r.json()["cover"] is None
    on_page = await _upload(client, team, f"{API}/nodes/{page['id']}/assets", "x.png", png(9, 9))
    r = await client.patch(url, headers=i, json={"cover": {"asset_id": on_page["id"]}})
    assert r.status_code == 422 and "not uploaded here" in r.json()["detail"]


async def test_only_space_admins_choose_the_space_cover(
    client: AsyncClient, team: Team, page: dict
) -> None:
    r = await client.patch(
        f"{API}/spaces/docs", headers=team.member.headers, json={"cover": {"preset": "color-lime"}}
    )
    assert r.status_code == 403


async def test_a_space_cover_can_be_an_image_uploaded_to_the_space(
    client: AsyncClient, team: Team, page: dict
) -> None:
    i, url = team.instance.headers, f"{API}/spaces/docs"
    image = await _upload(client, team, f"{url}/assets", "equipo.png", png(3000, 600))
    assert image["width"] <= 2048
    r = await client.patch(url, headers=i, json={"cover": {"asset_id": image["id"]}})
    assert r.status_code == 200, r.text
    assert r.json()["cover"] == {**NO_PHOTO, "kind": "image", "preset": None, "url": image["url"]}
    seen = await client.get(url, headers=team.member.headers)
    assert seen.json()["cover"]["url"] == image["url"]
    shown = await client.get(image["url"], headers=team.member.headers)
    assert shown.status_code == 200 and shown.headers["content-type"] == "image/png"
    r = await client.patch(
        f"{API}/nodes/{page['id']}", headers=i, json={"cover": {"asset_id": image["id"]}}
    )
    assert r.status_code == 422 and "not uploaded here" in r.json()["detail"]


async def test_a_space_image_says_what_to_fix(client: AsyncClient, team: Team, page: dict) -> None:
    i = team.instance.headers
    pdf = {"file": ("spec.pdf", b"%PDF-1.4\n%fake\n")}
    r = await client.post(f"{API}/spaces/docs/assets", headers=i, files=pdf)
    assert r.status_code == 422 and "must be a PNG" in r.json()["detail"]
    r = await client.post(f"{API}/spaces/docs/assets", headers=i, files={"file": ("x", b"")})
    assert r.status_code == 422 and "empty" in r.json()["detail"]
    image = {"file": ("x.png", png(9, 9))}
    r = await client.post(f"{API}/spaces/nowhere/assets", headers=i, files=image)
    assert r.status_code == 404


async def test_only_space_admins_upload_to_the_space(
    client: AsyncClient, team: Team, page: dict
) -> None:
    r = await client.post(
        f"{API}/spaces/docs/assets",
        headers=team.member.headers,
        files={"file": ("x.png", png(9, 9))},
    )
    assert r.status_code == 403


async def test_a_private_space_image_stays_private(client: AsyncClient, team: Team) -> None:
    mine = (await client.get(f"{API}/me/personal-space", headers=team.instance.headers)).json()
    image = await _upload(client, team, f"{API}/spaces/{mine['key']}/assets", "yo.png", png(12, 12))
    assert (await client.get(image["url"], headers=team.instance.headers)).status_code == 200
    assert (await client.get(image["url"], headers=team.member.headers)).status_code == 404


async def test_home_cards_and_public_links_carry_the_cover(
    client: AsyncClient, team: Team, page: dict
) -> None:
    i = team.instance.headers
    await client.patch(
        f"{API}/nodes/{page['id']}", headers=i, json={"cover": {"preset": "gallery-hills"}}
    )
    await client.patch(f"{API}/spaces/docs", headers=i, json={"cover": {"preset": "color-teal"}})
    await publish(client, team, page["id"])
    home = (await client.get(f"{API}/home", headers=team.member.headers)).json()
    assert home["featured"]["cover"]["preset"] == "gallery-hills"
    link = await client.post(f"{API}/public-links", headers=i, json={"node": page["id"]})
    token = link.json()["url"].rsplit("/", 1)[1]
    shown = (await client.get(f"{API}/pub/{token}")).json()
    assert shown["page"]["cover"]["preset"] == "gallery-hills"
    assert shown["space"]["cover"]["preset"] == "color-teal"
