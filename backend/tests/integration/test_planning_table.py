"""Planning's projects table (RAD-188): a row per project you can see."""

from httpx import AsyncClient

from tests.conftest import Team
from tests.integration.test_planning_overview import plan as plan  # the fixture

API = "/api/v1/planning"


async def test_the_table_has_a_row_per_project_you_can_see(client: AsyncClient, plan: Team) -> None:
    r = await client.get(f"{API}/table", headers=plan.member.headers)
    assert r.status_code == 200, r.text
    pa, pb = r.json()["rows"]
    assert (pa["project_key"], pa["start"], pa["end"]) == ("PA", "2026-11-02", "2026-12-15")
    assert (pa["tickets"], pa["done"], pa["state"]) == (2, 0, "no_forecast")
    assert pa["next_milestone"] == "V1" and pa["lead"] is None and pa["typed"] == []
    assert pb["end"] == "2027-01-10"
    r = await client.get(f"{API}/table?projects=PB,PC", headers=plan.member.headers)
    assert [x["project_key"] for x in r.json()["rows"]] == ["PB"]
    assert (await client.get(f"{API}/table?projects=n!", headers=plan.member.headers)).is_error


async def test_the_table_needs_an_account(client: AsyncClient, plan: Team) -> None:
    async with AsyncClient(transport=client._transport, base_url="http://test") as stranger:
        assert (await stranger.get(f"{API}/table")).status_code == 401
