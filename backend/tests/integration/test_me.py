from httpx import AsyncClient

from tests.conftest import ADMIN_PASSWORD, Actor, Team


async def test_change_display_name(client: AsyncClient, admin: Actor) -> None:
    r = await client.patch("/api/v1/me", headers=admin.headers, json={"display_name": " Fer  "})
    assert r.status_code == 200
    assert r.json()["display_name"] == "Fer"


async def test_time_zone_decides_the_day_of_the_notebook(client: AsyncClient, admin: Actor) -> None:
    assert (await client.get("/api/v1/me", headers=admin.headers)).json()["timezone"] is None
    days = set()
    # 26 hours apart: whatever time this runs, their calendars never agree.
    for zone in ("Etc/GMT+12", "Pacific/Kiritimati"):
        r = await client.patch("/api/v1/me", headers=admin.headers, json={"timezone": zone})
        assert r.status_code == 200, r.text
        assert r.json()["timezone"] == zone
        summary = await client.get("/api/v1/me/notebook/summary", headers=admin.headers)
        days.add(summary.json()["date"])
    assert len(days) == 2


async def test_unknown_time_zones_are_rejected(client: AsyncClient, admin: Actor) -> None:
    for zone in ("Mars/Olympus", "../etc/passwd", ""):
        r = await client.patch("/api/v1/me", headers=admin.headers, json={"timezone": zone})
        assert r.status_code == 422, zone
        assert r.json()["errors"][0]["field"] == "timezone"
    assert (await client.get("/api/v1/me", headers=admin.headers)).json()["timezone"] is None


async def test_time_zone_needs_a_person(client: AsyncClient, board: Team) -> None:
    client.cookies.clear()
    r = await client.patch("/api/v1/me", json={"timezone": "America/Mexico_City"})
    assert r.status_code == 401


async def test_change_password(client: AsyncClient, admin: Actor) -> None:
    r = await client.patch(
        "/api/v1/me",
        headers=admin.headers,
        json={"current_password": ADMIN_PASSWORD, "new_password": "brand-new-pw"},
    )
    assert r.status_code == 200
    r = await client.post(
        "/api/v1/auth/login", json={"email": "admin@example.com", "password": "brand-new-pw"}
    )
    assert r.status_code == 200


async def test_change_password_needs_current(client: AsyncClient, admin: Actor) -> None:
    r = await client.patch("/api/v1/me", headers=admin.headers, json={"new_password": "x" * 10})
    assert r.status_code == 422
    r = await client.patch(
        "/api/v1/me",
        headers=admin.headers,
        json={"current_password": "wrong-one", "new_password": "x" * 10},
    )
    assert r.status_code == 422
    assert r.json()["errors"][0]["field"] == "current_password"


async def test_unknown_fields_are_rejected(client: AsyncClient, admin: Actor) -> None:
    r = await client.patch("/api/v1/me", headers=admin.headers, json={"is_instance_admin": False})
    assert r.status_code == 422
