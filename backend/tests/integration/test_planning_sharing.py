"""Sharing a table of projects (RAD-188): each person sees only their projects' rows, and
nothing says there are others."""

from typing import Any

from httpx import AsyncClient

from tests.conftest import Actor, Team
from tests.integration.test_planning_overview import plan as plan  # the fixture
from tests.integration.test_planning_views import API, TYPED, keys, save


async def share(client: AsyncClient, who: Actor, view: str, **body: Any) -> dict[str, Any]:
    r = await client.put(f"{API}/views/{view}/shares", headers=who.headers, json=body)
    assert r.status_code == 200, r.text
    out: dict[str, Any] = r.json()
    return out


async def test_shared_people_see_only_their_projects(client: AsyncClient, plan: Team) -> None:
    view = await save(client, plan.instance, rows=TYPED | {"PC": {"end": "2027-03-01"}})
    url = f"{API}/views/{view['id']}"
    for who in (plan.member, plan.outsider):
        assert (await client.get(url, headers=who.headers)).status_code == 404
        assert (await client.get(f"{API}/views", headers=who.headers)).json()["items"] == []
    shared = await share(client, plan.instance, view["id"], people=[{"name": "luis"}])
    assert [(s["name"], s["can_edit"]) for s in shared["shared_with"]] == [("luis", False)]

    # Luis sees PA and PB as the owner does, and nothing about PC.
    r = await client.get(url, headers=plan.member.headers)
    assert keys(r.json()) == ["PA", "PB"] and "PC" not in r.text and "Oculto" not in r.text
    assert r.json()["rows"][0] == shared["rows"][0]
    assert not r.json()["can_edit"] and not r.json()["mine"]
    r = await client.patch(url, headers=plan.member.headers, json={"name": "Otro"})
    assert r.status_code == 403 and "shared with you to look at" in r.json()["detail"]

    # Sharing never lets anyone into a project.
    await share(client, plan.instance, view["id"], people=[{"name": "olga"}])
    assert (await client.get(url, headers=plan.member.headers)).status_code == 404
    r = await client.get(url, headers=plan.outsider.headers)
    assert r.status_code == 200 and r.json()["rows"] == []


async def test_an_editor_never_touches_what_they_cannot_see(
    client: AsyncClient, plan: Team
) -> None:
    view = await save(client, plan.instance, rows=TYPED | {"PC": {"end": "2027-03-01"}})
    url, h = f"{API}/views/{view['id']}", plan.member.headers
    await share(client, plan.instance, view["id"], people=[{"name": "luis", "can_edit": True}])
    r = await client.patch(
        url, headers=h, json={"projects": ["PB"], "rows": {"PB": {"end": "2027-02-01"}}}
    )
    assert r.status_code == 200 and keys(r.json()) == ["PB"]
    for call in (
        client.delete(url, headers=h),
        client.put(f"{url}/shares", headers=h, json={"people": []}),
        client.post(f"{url}/link", headers=h),
        client.delete(f"{url}/link", headers=h),
    ):
        assert (await call).status_code == 403
    mine = (await client.get(url, headers=plan.instance.headers)).json()
    assert keys(mine) == ["PB", "PC"]
    assert [row["end"] for row in mine["rows"]] == ["2027-02-01", "2027-03-01"]


async def test_share_with_a_group(client: AsyncClient, plan: Team) -> None:
    h = plan.instance.headers
    await client.post("/api/v1/groups", headers=h, json={"name": "diseno"})
    r = await client.put("/api/v1/groups/diseno/members/luis", headers=h)
    assert r.is_success, r.text
    view = await save(client, plan.instance)
    shared = await share(
        client, plan.instance, view["id"], groups=[{"name": "diseno", "can_edit": True}]
    )
    assert shared["shared_with"][0]["kind"] == "group"
    r = await client.get(f"{API}/views/{view['id']}", headers=plan.member.headers)
    assert r.status_code == 200 and r.json()["can_edit"]
    again = await share(client, plan.instance, view["id"], groups=[{"name": "diseno"}])
    assert not again["shared_with"][0]["can_edit"]


async def test_offers_only_people_and_groups_of_your_projects(
    client: AsyncClient, plan: Team
) -> None:
    h = plan.instance.headers
    for group in ("diseno", "ajeno"):
        await client.post("/api/v1/groups", headers=h, json={"name": group})
    await client.put("/api/v1/groups/ajeno/members/olga", headers=h)

    async def offered(who: Actor) -> tuple[set[str], list[str]]:
        r = (await client.get(f"{API}/people", headers=who.headers)).json()
        return {p["handle"] for p in r["people"]}, [g["name"] for g in r["groups"]]

    people, found = await offered(plan.member)
    assert {"luis", "agent-backend"} <= people and "olga" not in people and found == []
    assert await offered(plan.outsider) == ({"olga"}, ["ajeno"])
    r = await client.put(
        "/api/v1/projects/PA/group-roles/diseno", headers=h, json={"role": "viewer"}
    )
    assert r.is_success, r.text
    assert (await offered(plan.member))[1] == ["diseno"]
