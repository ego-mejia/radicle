"""RAD-182 (ADR 0071): the Mac app lets others on its network in, only when its owner says so."""

from collections.abc import AsyncIterator

import pytest
from httpx import ASGITransport, AsyncClient

from tests.conftest import Actor
from tests.integration.test_desktop_entry import ENTER, KEY
from tests.integration.test_desktop_entry import desktop as desktop
from tests.integration.test_invites import MONICA

NETWORK = "/api/v1/desktop/network"
LAN = "http://192.168.1.20:47800"


class Door:
    is_open = False
    url = LAN

    async def open(self) -> None:
        self.is_open = True

    async def close(self) -> None:
        self.is_open = False


@pytest.fixture
async def mac(client: AsyncClient, desktop: None) -> AsyncIterator[Actor]:
    """The owner in the Mac app's window, with its door to the network closed."""
    app = client._transport.app  # type: ignore[attr-defined]
    app.state.local_network = Door()
    await client.get(ENTER, params={"key": KEY}, follow_redirects=False)
    yield Actor("monica", {"X-CSRF-Token": client.cookies["radicle_csrf"]})
    del app.state.local_network


def from_network(client: AsyncClient) -> AsyncClient:
    app = client._transport.app  # type: ignore[attr-defined]
    return AsyncClient(transport=ASGITransport(app=app, client=("192.168.1.7", 1)), base_url=LAN)


async def test_the_owner_opens_and_closes_it(client: AsyncClient, mac: Actor) -> None:
    assert (await client.get(NETWORK)).json() == {"enabled": False, "url": LAN}
    r = await client.put(NETWORK, headers=mac.headers, json={"enabled": True})
    assert r.status_code == 200 and r.json()["enabled"] is True, r.text
    await client.put(NETWORK, headers=mac.headers, json={"enabled": True})  # changes nothing
    r = await client.put(NETWORK, headers=mac.headers, json={"enabled": False})
    assert r.json()["enabled"] is False
    log = (await client.get("/api/v1/audit", params={"action": "desktop"})).json()["items"]
    assert [e["details"]["after"]["enabled"] for e in log] == [False, True]


async def test_a_link_uses_the_address_others_can_open(client: AsyncClient, mac: Actor) -> None:
    luis = MONICA | {"handle": "luis", "email": "luis@example.com"}
    r = await client.post("/api/v1/users", headers=mac.headers, json=luis)
    assert r.json()["invite"]["url"].startswith("http://localhost:8000/invite/")
    await client.put(NETWORK, headers=mac.headers, json={"enabled": True})
    r = await client.post("/api/v1/users/luis/invite", headers=mac.headers)
    assert r.json()["url"].startswith(f"{LAN}/invite/")


async def test_only_in_the_app_on_the_mac(client: AsyncClient, mac: Actor) -> None:
    """An admin on the network can look, and a token can't open the door even on the Mac."""
    r = await client.patch("/api/v1/me", headers=mac.headers, json={"new_password": "huerto-2026"})
    assert r.json()["desktop"] is True
    async with from_network(client) as far:
        r = await far.post(
            "/api/v1/auth/login", json={"email": "monica", "password": "huerto-2026"}
        )
        assert r.status_code == 200 and r.json()["desktop"] is False
        csrf = {"X-CSRF-Token": far.cookies["radicle_csrf"]}
        assert (await far.get(NETWORK)).status_code == 200
        r = await far.put(NETWORK, headers=csrf, json={"enabled": True})
        assert r.status_code == 403 and r.json()["type"].endswith("/only_on_this_mac")
    token = await client.post("/api/v1/me/tokens", headers=mac.headers, json={"name": "claude"})
    client.cookies.clear()
    bearer = {"Authorization": f"Bearer {token.json()['token']}"}
    r = await client.put(NETWORK, headers=bearer, json={"enabled": True})
    assert r.status_code == 403


async def test_a_server_has_no_such_door(client: AsyncClient, admin: Actor) -> None:
    r = await client.get(NETWORK, headers=admin.headers)
    assert r.status_code == 404 and r.json()["type"].endswith("/not_desktop")
