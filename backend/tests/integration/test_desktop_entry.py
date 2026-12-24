"""The Mac app opens without signing in, and a password is optional (ADR 0051)."""

import io
from collections.abc import Iterator

import pytest
from httpx import AsyncClient
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from radicle import cli
from radicle.platform.config import get_settings
from radicle.platform.db.models import Session, User, UserKind
from radicle.platform.services import users
from tests.conftest import ADMIN_PASSWORD, Actor

KEY = "test-launch-key-0123456789"
ENTER = "/api/v1/desktop/enter"


@pytest.fixture
def desktop(client: AsyncClient, monkeypatch: pytest.MonkeyPatch) -> Iterator[None]:
    client._transport.client = ("127.0.0.1", 1234)  # type: ignore[attr-defined]
    monkeypatch.setenv("RADICLE_DESKTOP_KEY", KEY)
    monkeypatch.setenv("RADICLE_DESKTOP_USER", "monica")
    monkeypatch.setenv("RADICLE_DESKTOP_USER_NAME", "Mónica Díaz")
    get_settings.cache_clear()
    yield
    monkeypatch.undo()
    get_settings.cache_clear()


async def _enter(client: AsyncClient, key: str = KEY) -> str:
    r = await client.get(ENTER, params={"key": key}, follow_redirects=False)
    assert r.status_code == 303, r.text
    return r.headers["location"]


async def test_the_first_launch_creates_the_owner_and_signs_them_in(
    client: AsyncClient, db: AsyncSession, desktop: None
) -> None:
    assert await _enter(client) == "/approvals"
    me = (await client.get("/api/v1/me")).json()
    assert me["handle"] == "monica"
    assert me["display_name"] == "Mónica Díaz"
    assert me["is_instance_admin"] is True
    assert me["email"] is None
    assert me["has_password"] is False
    assert me["desktop"] is True
    # The next launch signs the same owner in; nobody new is created.
    client.cookies.clear()
    await _enter(client)
    assert (await client.get("/api/v1/me")).json()["handle"] == "monica"
    humans = await db.scalar(
        select(func.count()).select_from(User).where(User.kind == UserKind.human)
    )
    assert humans == 1


async def test_an_existing_instance_opens_as_its_first_admin(
    client: AsyncClient, admin: Actor, desktop: None
) -> None:
    client.cookies.clear()
    await _enter(client)
    me = (await client.get("/api/v1/me")).json()
    assert me["handle"] == admin.handle
    assert me["has_password"] is True


async def test_a_key_from_another_launch_is_refused(client: AsyncClient, desktop: None) -> None:
    r = await client.get(ENTER, params={"key": "not-the-key"}, follow_redirects=False)
    assert r.status_code == 403
    assert r.json()["type"].endswith("/wrong_desktop_key")
    assert "radicle_session" not in r.cookies
    assert (await client.get("/api/v1/me")).status_code == 401


async def test_a_server_has_no_desktop_entry(client: AsyncClient, admin: Actor) -> None:
    r = await client.get(ENTER, params={"key": "anything"}, follow_redirects=False)
    assert r.status_code == 404
    assert r.json()["type"].endswith("/not_desktop")
    assert (await client.get("/api/v1/me", headers=admin.headers)).json()["desktop"] is False


async def test_without_an_active_admin_the_mac_app_says_what_to_do(
    db: AsyncSession, admin: Actor
) -> None:
    owner = await db.scalar(select(User).where(User.handle == admin.handle))
    assert owner is not None
    owner.is_instance_admin = False
    with pytest.raises(Exception, match="reset-password") as err:
        await users.desktop_owner(db, handle="monica", display_name="Mónica")
    assert getattr(err.value, "code", None) == "no_owner"


async def test_the_owner_sets_a_password_without_a_current_one_and_signs_in_with_the_handle(
    client: AsyncClient, desktop: None
) -> None:
    await _enter(client)
    headers = {"X-CSRF-Token": client.cookies["radicle_csrf"]}
    r = await client.patch("/api/v1/me", headers=headers, json={"new_password": "huerto-2026"})
    assert r.status_code == 200, r.text
    assert r.json()["has_password"] is True
    # Forgot it: the Mac app changes it without the old one.
    r = await client.patch("/api/v1/me", headers=headers, json={"new_password": "otra-clave-9"})
    assert r.status_code == 200, r.text
    client.cookies.clear()
    r = await client.post(
        "/api/v1/auth/login", json={"email": "@Monica", "password": "otra-clave-9"}
    )
    assert r.status_code == 200, r.text
    assert r.json()["handle"] == "monica"


async def test_someone_else_on_the_mac_is_not_the_owner(client: AsyncClient, desktop: None) -> None:
    await _enter(client)
    headers = {"X-CSRF-Token": client.cookies["radicle_csrf"]}
    luis = {"handle": "luis", "display_name": "Luis", "email": "luis@example.com"}
    luis["password"] = "luis-clave-1"
    r = await client.post("/api/v1/users", headers=headers, json=luis)
    assert r.status_code == 201, r.text
    client.cookies.clear()
    login = {"email": "luis", "password": "luis-clave-1"}
    assert (await client.post("/api/v1/auth/login", json=login)).json()["desktop"] is False
    headers = {"X-CSRF-Token": client.cookies["radicle_csrf"]}
    r = await client.patch("/api/v1/me", headers=headers, json={"new_password": "otra-clave-9"})
    assert r.status_code == 422 and r.json()["type"].endswith("/current_password_required")


async def test_over_the_network_nobody_is_the_owner(
    client: AsyncClient, admin: Actor, desktop: None
) -> None:
    """The window's key is worth nothing there, and a new password needs the current one."""
    client._transport.client = ("192.168.1.7", 1234)  # type: ignore[attr-defined]
    r = await client.get(ENTER, params={"key": KEY}, follow_redirects=False)
    assert r.status_code == 403
    assert (await client.get("/api/v1/me", headers=admin.headers)).json()["desktop"] is False
    r = await client.patch(
        "/api/v1/me", headers=admin.headers, json={"new_password": "otra-clave-9"}
    )
    assert r.status_code == 422


async def test_a_server_still_asks_for_the_current_password(
    client: AsyncClient, admin: Actor
) -> None:
    r = await client.patch("/api/v1/me", headers=admin.headers, json={"new_password": "x" * 10})
    assert r.status_code == 422
    assert r.json()["type"].endswith("/current_password_required")
    assert (await client.get("/api/v1/me", headers=admin.headers)).json()["has_password"] is True


async def test_a_person_signs_in_with_their_handle(client: AsyncClient, admin: Actor) -> None:
    r = await client.post(
        "/api/v1/auth/login", json={"email": admin.handle, "password": "wrong-password"}
    )
    assert r.status_code == 401
    r = await client.post(
        "/api/v1/auth/login", json={"email": admin.handle, "password": ADMIN_PASSWORD}
    )
    assert r.status_code == 200


async def test_reset_password_sets_a_new_one_and_ends_every_session(
    db: AsyncSession, admin: Actor
) -> None:
    user = await users.reset_password(db, "admin@example.com", "nueva-clave-1")
    assert user.handle == admin.handle
    sessions = await db.scalar(
        select(func.count()).select_from(Session).where(Session.user_id == user.id)
    )
    assert sessions == 0
    with pytest.raises(Exception, match="No person") as err:
        await users.reset_password(db, "@nadie", "nueva-clave-1")
    assert getattr(err.value, "code", None) == "user_not_found"


def test_the_cli_reads_a_piped_password(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr("sys.stdin", io.StringIO("piped-pass-1\n"))
    assert cli._read_new_password() == "piped-pass-1"


def test_the_cli_asks_twice_on_a_terminal(monkeypatch: pytest.MonkeyPatch) -> None:
    class Tty(io.StringIO):
        def isatty(self) -> bool:
            return True

    monkeypatch.setattr("sys.stdin", Tty())
    answers = iter(["huerto-2026", "huerto-2026", "huerto-2026", "otra"])
    monkeypatch.setattr(cli.getpass, "getpass", lambda _prompt: next(answers))
    assert cli._read_new_password() == "huerto-2026"
    with pytest.raises(SystemExit, match="don't match"):
        cli._read_new_password()
