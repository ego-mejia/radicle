"""Where did I leave off: the day's summary of your notebook, from its dates alone."""

import uuid
from datetime import UTC, date, datetime, timedelta

from httpx import AsyncClient
from sqlalchemy import update
from sqlalchemy.ext.asyncio import AsyncSession

from radicle.docket.db.models import NotebookEntry, User
from radicle.docket.services import notebook_summary
from radicle.platform.services import view_blocks
from tests.conftest import Team, new_ticket
from tests.integration.test_notebook import API, add

TODAY = datetime.now(UTC).date()


def day(n: int) -> str:
    return (TODAY + timedelta(days=n)).isoformat()


async def backdate(db: AsyncSession, entry: dict, **when: datetime) -> None:
    await db.execute(
        update(NotebookEntry).where(NotebookEntry.id == uuid.UUID(entry["id"])).values(**when)
    )


async def test_summary_of_the_day(client: AsyncClient, board: Team, db: AsyncSession) -> None:
    h = board.member.headers
    await new_ticket(client, board.member, title="Probar el botón")
    yesterday = datetime.now(UTC) - timedelta(days=1)
    [today] = await add(client, h, {"text": "Probar el botón rojo", "due_date": day(0)})
    [late] = await add(client, h, {"text": "Pedirle a Mónica los casos", "due_date": day(-3)})
    [started] = await add(client, h, {"text": "PR de Mónica", "due_date": day(5), "ticket": "PA-1"})
    [idea] = await add(client, h, {"text": "Idea: plantilla de minuta"})
    [done, old] = await add(client, h, {"text": "Mover los datos"}, {"text": "Elegir el ícono"})
    await client.post(f"{API}/{started['id']}/start", headers=h, json={})
    await client.post(f"{API}/{done['id']}/close", headers=h)
    await client.post(f"{API}/{old['id']}/close", headers=h)
    await backdate(db, idea, created_at=yesterday)
    await backdate(db, old, closed_at=yesterday)

    r = await client.get(f"{API}/summary", headers=h, params={"lang": "es"})
    assert r.status_code == 200, r.text
    s = r.json()
    assert s["date"] == TODAY.isoformat() and s["pending"] == 4 and s["closed_yesterday"] == 1
    assert [e["id"] for e in s["due_today"]] == [today["id"]]
    assert [e["id"] for e in s["late"]] == [late["id"]]
    assert [e["id"] for e in s["left_yesterday"]] == [idea["id"]]
    assert [e["id"] for e in s["focus"]] == [started["id"], late["id"], today["id"]]
    assert [d["closed"] for d in s["closed_by_day"]][-2:] == [1, 1]

    note, tiles, focus, left, bars = s["blocks"]
    assert note == {
        "type": "note",
        "tone": "warn",
        "text": "Ayer cerraste 1. Hoy vence 1, y sigue atrasado: pedirle a Mónica los casos.",
    }
    assert [t["value"] for t in tiles["items"]] == [4, 1, 2]
    assert tiles["items"][1]["delta"] == "+1 atrasado"
    assert focus["title"] == "Lo más importante"
    assert focus["rows"][0] == {"entry": "PR de Mónica", "due": "En curso", "ticket": "PA-1"}
    assert focus["rows"][1]["due"].startswith("Venció") and focus["rows"][2]["due"] == "Hoy"
    assert left["rows"] == [{"entry": idea["text"], "due": "Sin fecha", "ticket": ""}]
    assert bars["type"] == "bars" and bars["series"][0]["values"][-2:] == [1, 1]
    for block in s["blocks"]:
        assert view_blocks.validate(block) == block

    english = (await client.get(f"{API}/summary", headers=h)).json()["blocks"][0]["text"]
    assert english.startswith("Yesterday you closed 1. 1 due today, and still late:")


async def test_summary_errors_and_permissions(client: AsyncClient, board: Team) -> None:
    r = await client.get(f"{API}/summary", headers=board.member.headers, params={"lang": "fr"})
    assert r.status_code == 422
    await new_ticket(client, board.admin, title="Solo del equipo")
    await add(client, board.member.headers, {"text": "Mío", "due_date": day(0), "ticket": "PA-1"})
    other = (await client.get(f"{API}/summary", headers=board.viewer.headers)).json()
    assert other["pending"] == 0 and other["focus"] == []
    assert other["blocks"][0]["text"] == "Yesterday you closed none. Nothing due today."
    async with AsyncClient(transport=client._transport, base_url="http://test") as anonymous:
        assert (await anonymous.get(f"{API}/summary")).status_code == 401

    await client.delete("/api/v1/projects/PA/members/luis", headers=board.admin.headers)
    mine = await client.get(f"{API}/summary", headers=board.member.headers)
    assert "PA-1" not in mine.text and "Solo del equipo" not in mine.text


def test_time_zone_falls_back() -> None:
    assert str(notebook_summary.zone(User(timezone="America/Monterrey"))) == "America/Monterrey"
    assert str(notebook_summary.zone(User(timezone="Mars/Olympus"))) == "UTC"
    assert notebook_summary.DAYS["es"][date(2026, 12, 22).weekday()] == "mar"
