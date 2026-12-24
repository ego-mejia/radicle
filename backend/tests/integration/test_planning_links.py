"""The public link of a table of projects (RAD-188): read-only, without an account, only
projects its owner administers, until it is revoked."""

from httpx import AsyncClient
from sqlalchemy import select, update
from sqlalchemy.ext.asyncio import AsyncSession

from radicle.docket.db.models import AuditEntry, User
from tests.conftest import Team
from tests.integration.test_planning_overview import plan as plan  # the fixture
from tests.integration.test_planning_sharing import share
from tests.integration.test_planning_views import API, TYPED, keys, save


async def test_a_public_link_opens_without_an_account_until_it_is_revoked(
    client: AsyncClient, db: AsyncSession, plan: Team
) -> None:
    h = plan.instance.headers
    view = await save(client, plan.instance, projects=["PA", "PB"], rows=TYPED)
    url = f"{API}/views/{view['id']}"
    r = await client.post(f"{url}/link", headers=h)
    assert r.status_code == 201, r.text
    token = r.json()["public_link"]["url"].rsplit("/plan/", 1)[1]
    assert r.json()["public_link"]["left_out"] == []
    assert (
        (await client.post(f"{url}/link", headers=h)).json()["public_link"]["url"].endswith(token)
    )

    async with AsyncClient(transport=client._transport, base_url="http://test") as stranger:
        r = await stranger.get(f"{API}/pub/{token}")
        assert r.status_code == 200 and r.headers["cache-control"] == "no-store"
        assert [x["project_key"] for x in r.json()["rows"]] == ["PA", "PB"]
        assert r.json()["rows"][0]["end"] == "2026-12-20"
        assert "ana@" not in r.text and "handle" not in r.text
        page = await stranger.get(f"/plan/{token}")
        assert page.status_code == 200 and "noindex" in page.headers["x-robots-tag"]

        # Only the view's columns leave.
        await client.patch(url, headers=h, json={"columns": ["end"]})
        row = (await stranger.get(f"{API}/pub/{token}")).json()["rows"][0]
        assert row["end"] and row["start"] is None and row["lead"] is None
        assert row["percent"] is None and row["state"] is None and row["next_milestone"] is None

        r = await client.delete(f"{url}/link", headers=h)
        assert r.json()["public_link"] is None
        r = await stranger.get(f"{API}/pub/{token}")
        assert r.status_code == 404 and "doesn't open anymore" in r.json()["detail"]
        assert (await stranger.get(f"/plan/{token}")).status_code == 404
        assert (await stranger.get(f"{API}/pub/nope")).status_code == 404
    actions = list(
        await db.scalars(select(AuditEntry.action).where(AuditEntry.target_type == "planning_view"))
    )
    assert sorted(actions) == ["planning.link_create", "planning.link_revoke"]


async def test_the_link_shows_only_projects_its_owner_administers(
    client: AsyncClient, db: AsyncSession, plan: Team
) -> None:
    ana, admin = plan.admin.headers, plan.instance.headers
    await client.put("/api/v1/projects/PB/members/ana", headers=admin, json={"role": "member"})
    # Luis administers nothing: no link for him.
    his = await save(client, plan.member)
    r = await client.post(f"{API}/views/{his['id']}/link", headers=plan.member.headers)
    assert r.status_code == 403 and "projects you administer" in r.json()["detail"]

    view = await save(client, plan.admin)
    url = f"{API}/views/{view['id']}"
    link = (await client.post(f"{url}/link", headers=ana)).json()["public_link"]
    assert link["left_out"] == ["PB"]
    token = link["url"].rsplit("/", 1)[1]

    async def shown() -> list[str]:
        r = await client.get(f"{API}/pub/{token}")
        return [x["project_key"] for x in r.json()["rows"]]

    assert await shown() == ["PA"]
    # Now an admin of PB, but the link keeps what she published until she saves the view.
    await client.put("/api/v1/projects/PB/members/ana", headers=admin, json={"role": "admin"})
    assert await shown() == ["PA"]
    await client.patch(url, headers=ana, json={"projects": ["PA", "PB"]})
    assert await shown() == ["PA", "PB"]
    # Someone who can change the view can't add a project to the link.
    await client.patch(url, headers=ana, json={"projects": ["PA"]})
    await share(client, plan.admin, view["id"], people=[{"name": "luis", "can_edit": True}])
    r = await client.patch(url, headers=plan.member.headers, json={"projects": ["PA", "PB"]})
    assert keys(r.json()) == ["PA", "PB"] and await shown() == ["PA"]
    # She stops administering PA: its row leaves the link at once.
    await client.put("/api/v1/projects/PA/members/ana", headers=admin, json={"role": "viewer"})
    assert await shown() == []
    await db.execute(update(User).where(User.handle == "ana").values(is_active=False))
    assert (await client.get(f"{API}/pub/{token}")).status_code == 404


async def test_only_the_owner_sees_the_link(client: AsyncClient, plan: Team) -> None:
    view = await save(client, plan.instance)
    url = f"{API}/views/{view['id']}"
    await client.post(f"{url}/link", headers=plan.instance.headers)
    await share(client, plan.instance, view["id"], people=[{"name": "luis", "can_edit": True}])
    assert (await client.get(url, headers=plan.member.headers)).json()["public_link"] is None
