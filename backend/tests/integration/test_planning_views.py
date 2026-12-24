"""The table of projects (RAD-188): saved with a name."""

from typing import Any

import pytest
from httpx import AsyncClient
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from radicle.docket.db.models import PlanningView
from tests.conftest import Actor, Team
from tests.integration.test_planning_overview import plan as plan  # the fixture

API = "/api/v1/planning"
TYPED = {"PA": {"start": "2026-11-01", "end": "2026-12-20", "lead": "ana"}}


async def save(client: AsyncClient, who: Actor, **body: Any) -> dict[str, Any]:
    r = await client.post(f"{API}/views", headers=who.headers, json={"name": "Plan Q1"} | body)
    assert r.status_code == 201, r.text
    view: dict[str, Any] = r.json()
    return view


def keys(view: dict[str, Any]) -> list[str]:
    return [row["project_key"] for row in view["rows"]]


async def test_save_change_and_delete_a_view(client: AsyncClient, plan: Team) -> None:
    h = plan.instance.headers
    view = await save(client, plan.instance, projects=["PB", "PA"], rows=TYPED)
    assert keys(view) == ["PB", "PA"] and view["mine"] and view["can_edit"]
    row = view["rows"][1]
    assert (row["start"], row["end"], row["typed"]) == (
        "2026-11-01",
        "2026-12-20",
        ["start", "end"],
    )
    assert row["lead"]["handle"] == "ana" and view["public_link"] is None

    url = f"{API}/views/{view['id']}"
    r = await client.patch(
        url,
        headers=h,
        json={"name": "Plan Q2", "columns": ["end", "lead"], "rows": {"PA": {"end": None}}},
    )
    assert r.json()["name"] == "Plan Q2" and r.json()["columns"] == ["lead", "end"]
    # Only what it says changes: PA goes back to the calculated end and keeps the rest.
    assert keys(r.json()) == ["PB", "PA"] and r.json()["projects"] == ["PB", "PA"]
    row = r.json()["rows"][1]
    assert row["typed"] == ["start"] and row["lead"]["handle"] == "ana"
    r = await client.patch(url, headers=h, json={"rows": {"PB": {"lead": "luis"}}})
    assert [x["lead"]["handle"] for x in r.json()["rows"]] == ["luis", "ana"]
    r = await client.patch(url, headers=h, json={"rows": {"PA": {"end": "2026-10-01"}}})
    assert r.status_code == 422 and "PA ends before it starts" in r.json()["detail"]
    r = await client.patch(url, headers=h, json={"states": ["at_risk"]})
    assert r.json()["rows"] == [] and r.json()["states"] == ["at_risk"]
    assert [v["name"] for v in (await client.get(f"{API}/views", headers=h)).json()["items"]] == [
        "Plan Q2"
    ]
    assert (await client.delete(url, headers=h)).status_code == 204
    assert (await client.get(url, headers=h)).status_code == 404


async def test_a_new_project_is_not_added_by_itself(client: AsyncClient, plan: Team) -> None:
    view = await save(client, plan.instance)
    assert keys(view) == ["PA", "PB", "PC"]
    body = {"key": "PZ", "name": "Nuevo"}
    await client.post("/api/v1/projects", headers=plan.instance.headers, json=body)
    r = await client.get(f"{API}/views/{view['id']}", headers=plan.instance.headers)
    assert keys(r.json()) == ["PA", "PB", "PC"]


@pytest.mark.parametrize(
    ("body", "says"),
    [
        ({"projects": ["PC"]}, "can't see PC"),
        ({"rows": {"PC": {"start": "2026-01-01"}}}, "can't see PC"),
        ({"rows": {"PA": {"start": "2026-02-01", "end": "2026-01-01"}}}, "ends before it starts"),
        ({"name": "   "}, "at least 1 character"),
        ({"columns": ["budget"]}, ""),
        ({"rows": {"PA": {"lead": "nobody"}}}, "nobody"),
    ],
)
async def test_errors_say_what_is_wrong(
    client: AsyncClient, plan: Team, body: dict[str, Any], says: str
) -> None:
    r = await client.post(f"{API}/views", headers=plan.member.headers, json={"name": "Plan"} | body)
    assert r.status_code in (404, 422) and says in r.text


async def test_without_signing_in_there_are_no_views(
    client: AsyncClient, db: AsyncSession, plan: Team
) -> None:
    await save(client, plan.instance)
    assert await db.scalar(select(PlanningView.id)) is not None
    async with AsyncClient(transport=client._transport, base_url="http://test") as stranger:
        for path in ("/views", "/table", "/people"):
            assert (await stranger.get(API + path)).status_code == 401
        assert (await stranger.post(f"{API}/views", json={"name": "x"})).status_code in (401, 403)
