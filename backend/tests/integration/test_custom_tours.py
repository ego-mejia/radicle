"""Tours someone made for the Help page (RAD-211, ADR 0082): only steps that can be played, who
sees each one and who changes it."""

import io
import json
import zipfile
from typing import Any

from httpx import AsyncClient, Response
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from radicle.docket.db.models import CustomTour, User
from radicle.docket.services import bundle_format, custom_tours
from tests.conftest import Actor, Team

API = "/api/v1"
TOURS = f"{API}/assistant/tours"
STEPS: list[dict[str, Any]] = [
    {"target": "projects.create", "action": "click", "text": "A project starts here."},
    {"target": "project-form.name", "action": "point", "text": "Give it a **name**."},
]


async def make(client: AsyncClient, who: Actor, **more: Any) -> dict[str, Any]:
    body = {"title": "Start a project", "steps": STEPS} | more
    r = await client.post(TOURS, headers=who.headers, json=body)
    assert r.status_code == 201, r.text
    return dict(r.json())


async def titles(client: AsyncClient, who: Actor) -> list[str]:
    r = await client.get(TOURS, headers=who.headers)
    assert r.status_code == 200, r.text
    return [t["title"] for t in r.json()["items"]]


async def test_what_a_tour_can_point_at(client: AsyncClient, team: Team) -> None:
    r = await client.get(f"{API}/assistant/tour-targets", headers=team.member.headers)
    assert r.status_code == 200, r.text
    known = {t["target"]: t for t in r.json()["items"]}
    assert known["projects.create"]["page"] == "/"
    assert known["projects.create"]["can_click"] and known["projects.create"]["after"] is None
    assert known["project-form.name"]["after"] == "projects.create"
    assert not known["project-form.submit"]["can_click"]
    client.cookies.clear()
    assert (await client.get(f"{API}/assistant/tour-targets")).status_code == 401


async def test_who_sees_a_tour_and_who_changes_it(
    client: AsyncClient, team: Team, admin: Actor
) -> None:
    mine = await make(client, team.member, description="  In  a line ")
    assert (mine["shared"], mine["mine"], mine["can_change"]) == (False, True, True)
    assert mine["description"] == "In a line"
    assert [s["page"] for s in mine["steps"]] == ["/", None]
    url = f"{TOURS}/{mine['id']}"
    # Nobody else sees it until it is shared, not even an instance admin.
    for other in (team.viewer, admin):
        assert await titles(client, other) == []
        r = await client.get(url, headers=other.headers)
        assert r.status_code == 404 and r.json()["type"].endswith("tour_not_found")
        assert (await client.delete(url, headers=other.headers)).status_code == 404

    r = await client.patch(url, headers=team.member.headers, json={"shared": True})
    assert r.status_code == 200 and r.json()["shared"] and r.json()["title"] == "Start a project"
    r = await client.get(url, headers=team.viewer.headers)
    assert (r.json()["mine"], r.json()["can_change"]) == (False, False)
    r = await client.patch(url, headers=team.viewer.headers, json={"title": "Mine now"})
    assert r.status_code == 403 and "who made this tour" in r.json()["detail"]
    assert (await client.delete(url, headers=team.viewer.headers)).status_code == 403

    # An instance admin keeps what everyone sees in order.
    r = await client.patch(url, headers=admin.headers, json={"title": "A new project"})
    assert r.status_code == 200 and r.json()["owner"]["handle"] == mine["owner"]["handle"]
    assert await titles(client, team.viewer) == ["A new project"]
    assert (await client.delete(url, headers=admin.headers)).status_code == 204
    assert await titles(client, team.member) == []


async def test_a_tour_an_agent_makes_is_for_everyone(client: AsyncClient, team: Team) -> None:
    assert (await make(client, team.agent))["shared"]
    assert not (await make(client, team.agent, title="Draft", shared=False))["shared"]
    assert await titles(client, team.member) == ["Start a project"]


async def test_only_what_can_be_played_is_saved(client: AsyncClient, team: Team) -> None:
    lost = [STEPS[0], STEPS[1] | {"target": "project-form.nam"}]
    for body, why in (
        ({"title": "Bad", "steps": lost}, "Step 2: nothing on the screen is called"),
        ({"title": " ", "steps": STEPS}, "title of up to 80"),
        ({"title": "x" * 81, "steps": STEPS}, "title of up to 80"),
        ({"title": "Bad", "steps": STEPS, "description": "x" * 301}, "under 300"),
    ):
        r = await client.post(TOURS, headers=team.member.headers, json=body)
        assert r.status_code == 422 and r.json()["type"].endswith("invalid_tour"), r.text
        assert why in r.json()["detail"], r.json()["detail"]
    mine = await make(client, team.member)
    url = f"{TOURS}/{mine['id']}"
    r = await client.patch(url, headers=team.member.headers, json={"steps": lost})
    assert r.status_code == 422 and await titles(client, team.member) == ["Start a project"]


async def test_a_part_that_no_longer_exists_is_skipped(
    client: AsyncClient, team: Team, db: AsyncSession
) -> None:
    """A tour saved with an older Radicle still plays what is left of it."""
    old = {"target": "nav.gone", "action": "point", "text": "It was here."}
    owner = await db.scalar(select(User.id).where(User.handle == team.member.handle))
    db.add(CustomTour(owner_id=owner, title="Old", steps=[old, STEPS[0]]))
    await db.commit()
    r = await client.get(TOURS, headers=team.member.headers)
    assert [s["target"] for s in r.json()["items"][0]["steps"]] == ["projects.create"]


async def test_a_limit_per_person(client: AsyncClient, team: Team, monkeypatch: Any) -> None:
    monkeypatch.setattr(custom_tours, "MAX_TOURS", 1)
    await make(client, team.member)
    body = {"title": "One more", "steps": STEPS}
    r = await client.post(TOURS, headers=team.member.headers, json=body)
    assert r.status_code == 422 and "Delete one first" in r.json()["detail"]
    await make(client, team.viewer)


async def send(client: AsyncClient, who: Actor, step: str, data: bytes) -> Response:
    files = {"file": ("t.radicle", data, "application/octet-stream")}
    return await client.post(f"{API}/bundles/{step}", headers=who.headers, files=files)


async def test_a_tour_travels_as_a_file(client: AsyncClient, team: Team) -> None:
    made = await make(client, team.member, description="From zero", shared=True)
    url = f"{TOURS}/{made['id']}/bundle"
    r = await client.get(url, headers=team.viewer.headers)
    assert r.status_code == 200 and "start-a-project.radicle" in r.headers["content-disposition"]
    with zipfile.ZipFile(io.BytesIO(r.content)) as z:
        inside = json.loads(z.read("tour/tour.json"))
        everything = b"".join(z.read(n) for n in z.namelist()).decode()
    assert inside == {"title": "Start a project", "description": "From zero", "steps": STEPS}
    assert made["owner"]["handle"] not in everything, "it doesn't say whose it is"

    data = r.content
    r = await send(client, team.viewer, "preview", data)
    assert r.status_code == 200 and r.json()["items"][0]["action"] == "create", r.text
    r = await send(client, team.viewer, "import", data)
    assert r.status_code == 200 and r.json()["kind"] == "tour", r.text
    ref = r.json()["items"][0]["ref"]
    mine = (await client.get(f"{TOURS}/{ref}", headers=team.viewer.headers)).json()
    assert mine["mine"] and not mine["shared"] and mine["steps"] == made["steps"]
    r = await send(client, team.viewer, "import", data)
    assert r.json()["items"][0] == r.json()["items"][0] | {"action": "unchanged", "ref": ref}

    r = await client.get(f"{TOURS}/{ref}/bundle", headers=team.member.headers)
    assert r.status_code == 404


async def test_a_file_with_a_broken_tour(client: AsyncClient, team: Team) -> None:
    entry = {"kind": "tour", "ref": "x", "name": "X", "description": ""}
    meta = bundle_format.manifest("tour", "X", None, [entry])
    bad = [STEPS[0] | {"target": "nav.gone"}]
    for content in ("nope", "[]", '{"title": "X"}', json.dumps({"title": 3, "steps": STEPS})):
        data = bundle_format.pack(meta, [("tour/tour.json", content)])
        r = await send(client, team.member, "import", data)
        assert r.status_code == 422 and "tour/tour.json" in r.json()["detail"], r.text
    data = bundle_format.pack(meta, [("tour/tour.json", json.dumps({"title": "X", "steps": bad}))])
    r = await send(client, team.member, "import", data)
    assert r.status_code == 422 and "Step 1" in r.json()["detail"], r.text
