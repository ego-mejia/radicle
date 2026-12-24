"""RAD-182 (ADR 0071): an account whose person makes their own password with a link."""

from datetime import timedelta
from typing import Any

import pytest
from httpx import ASGITransport, AsyncClient
from sqlalchemy import update
from sqlalchemy.ext.asyncio import AsyncSession

from radicle.platform.db.models import UserInvite
from radicle.platform.db.models.base import utcnow
from tests.conftest import Actor, Team
from tests.mcp.conftest import McpFor, error_text, payload
from tests.mcp.conftest import mcp_for as mcp_for

API = "/api/v1"
MONICA = {"handle": "monica", "display_name": "Mónica", "email": "monica@example.com"}


@pytest.fixture
async def visitor(client: AsyncClient) -> Any:
    transport = ASGITransport(app=client._transport.app, client=("10.0.0.2", 1))  # type: ignore[attr-defined]
    async with AsyncClient(transport=transport, base_url="http://test") as other:
        yield other


async def new_link(client: AsyncClient, admin: Actor) -> str:
    r = await client.post(f"{API}/users", headers=admin.headers, json=MONICA)
    assert r.status_code == 201, r.text
    return path_of(r.json()["invite"]["url"])


def path_of(url: str) -> str:
    start, _, token = url.partition("/invite/")
    assert start == "http://localhost:8000" and len(token) > 30
    return f"{API}/invites/{token}"


async def test_monica_makes_her_password_and_enters(
    client: AsyncClient, admin: Actor, visitor: AsyncClient
) -> None:
    link = await new_link(client, admin)
    r = await visitor.post(f"{API}/auth/login", json={"email": "monica", "password": "whatever-1"})
    assert r.status_code == 401, "no password yet"
    shown = (await visitor.get(link)).json()
    assert (shown["handle"], shown["display_name"]) == ("monica", "Mónica")
    assert "email" not in shown
    assert (await visitor.post(link, json={"password": "short"})).status_code == 422
    r = await visitor.post(link, json={"password": "huerto-2026"})
    assert r.status_code == 200, r.text
    assert (r.json()["handle"], r.json()["desktop"]) == ("monica", False)
    assert (await visitor.get(f"{API}/me")).json()["has_password"] is True
    # It works once, and the message says what to do.
    r = await visitor.get(link)
    assert r.status_code == 404 and "sign in" in r.json()["detail"]
    audit = (await client.get(f"{API}/audit", headers=admin.headers)).json()["items"]
    assert {"user.create", "user.invite", "user.invite_accept"} <= {e["action"] for e in audit}
    assert link.rsplit("/", 1)[1] not in str(audit), "the link is never written down"


async def test_the_list_says_who_has_not_entered(
    client: AsyncClient, admin: Actor, visitor: AsyncClient
) -> None:
    link = await new_link(client, admin)

    async def waits() -> dict[str, bool]:
        items = (await client.get(f"{API}/users", headers=admin.headers)).json()["items"]
        return {u["handle"]: u["invite_expires_at"] is not None for u in items}

    assert {k: v for k, v in (await waits()).items() if v} == {"monica": True}
    await visitor.post(link, json={"password": "huerto-2026"})
    assert not any((await waits()).values())


async def test_another_link_replaces_the_first_and_a_forgotten_password(
    client: AsyncClient, admin: Actor, visitor: AsyncClient
) -> None:
    first = await new_link(client, admin)
    r = await client.post(f"{API}/users/monica/invite", headers=admin.headers)
    assert r.status_code == 201, r.text
    assert (await visitor.get(first)).status_code == 404
    second = path_of(r.json()["url"])
    await visitor.post(second, json={"password": "huerto-2026"})
    r = await client.post(f"{API}/users/monica/invite", headers=admin.headers)
    assert (await visitor.get(f"{API}/me")).status_code == 200, "still in until it is used"
    third = path_of(r.json()["url"])
    assert (await client.post(third, json={"password": "otra-clave-9"})).status_code == 200
    assert (await visitor.get(f"{API}/me")).status_code == 401, "her old session ended"
    creds = {"email": "monica@example.com", "password": "otra-clave-9"}
    assert (await visitor.post(f"{API}/auth/login", json=creds)).status_code == 200


async def test_a_link_expires(
    client: AsyncClient, db: AsyncSession, admin: Actor, visitor: AsyncClient
) -> None:
    link = await new_link(client, admin)
    await db.execute(update(UserInvite).values(expires_at=utcnow() - timedelta(minutes=1)))
    r = await visitor.post(link, json={"password": "huerto-2026"})
    assert r.status_code == 410 and r.json()["type"].endswith("/invite_expired")


async def test_no_link_for_an_agent_or_someone_deactivated(
    client: AsyncClient, admin: Actor, visitor: AsyncClient
) -> None:
    link = await new_link(client, admin)
    await client.post(
        f"{API}/agents", headers=admin.headers, json={"handle": "bot", "display_name": "Bot"}
    )
    r = await client.post(f"{API}/users/bot/invite", headers=admin.headers)
    assert r.status_code == 409 and r.json()["type"].endswith("/not_a_person")
    off = {"is_active": False}
    await client.patch(f"{API}/users/monica", headers=admin.headers, json=off)
    assert (await visitor.get(link)).status_code == 404
    r = await client.post(f"{API}/users/monica/invite", headers=admin.headers)
    assert r.status_code == 409 and "Activate" in r.json()["detail"]


async def test_over_mcp_an_admin_gets_the_link_and_nobody_else(
    client: AsyncClient, board: Team, mcp_for: McpFor
) -> None:
    r = await client.post(
        f"{API}/me/tokens", headers=board.instance.headers, json={"name": "claude"}
    )
    me = Actor(board.instance.handle, {"Authorization": f"Bearer {r.json()['token']}"})
    async with mcp_for(me) as mcp:
        made = payload(await mcp.call_tool("invite_person", MONICA))
        assert made["handle"] == "monica" and "/invite/" in made["link"]
        again = payload(await mcp.call_tool("invite_person", {"handle": "@monica"}))
        assert again["link"] != made["link"]
    async with mcp_for(board.member) as mcp:
        refused = error_text(await mcp.call_tool("invite_person", {"handle": "monica"}))
        assert "instance admins" in refused
