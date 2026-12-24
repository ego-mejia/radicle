"""Unsplash (RAD-186, ADR 0060): off until an instance admin saves the key, which is stored
encrypted; the client hotlinks, credits and reports each pick. Unsplash is mocked."""

import json

import httpx
import pytest
from httpx import AsyncClient
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from radicle.platform.db.models import InstanceSetting
from radicle.platform.errors import NotFound, ValidationFailed
from radicle.platform.services import unsplash
from tests.conftest import Team
from tests.integration.unsplash_helpers import KEY, fake_unsplash

ADMIN = "/api/v1/admin/unsplash"


@pytest.fixture
def unsplash_api(monkeypatch: pytest.MonkeyPatch) -> list[httpx.Request]:
    return fake_unsplash(monkeypatch)


async def test_admins_save_the_key_encrypted(
    client: AsyncClient, db: AsyncSession, team: Team
) -> None:
    i = team.instance.headers
    off = {"enabled": False, "has_key": False, "app_name": "radicle"}
    assert (await client.get(ADMIN, headers=i)).json() == off
    r = await client.put(ADMIN, headers=i, json={"access_key": KEY, "app_name": "radicle_docs"})
    assert r.json() == {"enabled": True, "has_key": True, "app_name": "radicle_docs"}
    assert KEY not in r.text
    row = await db.scalar(select(InstanceSetting).where(InstanceSetting.key == "unsplash"))
    assert row is not None and row.value["access_key"].startswith("v1:")
    assert KEY not in json.dumps(row.value)
    r = await client.put(ADMIN, headers=i, json={"access_key": ""})
    assert r.json()["enabled"] is False and r.json()["app_name"] == "radicle_docs"
    entries = (await client.get("/api/v1/audit", headers=i, params={"action": "settings"})).json()
    changes = [e for e in entries["items"] if e["target_id"] == "unsplash"]
    assert len(changes) == 2 and KEY not in json.dumps(changes)


async def test_a_bad_app_name_says_what_fits(client: AsyncClient, team: Team) -> None:
    r = await client.put(ADMIN, headers=team.instance.headers, json={"app_name": "mi app"})
    assert r.status_code == 422 and "letters, digits" in r.json()["detail"]


async def test_only_instance_admins_see_or_set_the_key(client: AsyncClient, team: Team) -> None:
    member = team.member.headers
    assert (await client.get(ADMIN, headers=member)).status_code == 403
    assert (await client.put(ADMIN, headers=member, json={"access_key": "x"})).status_code == 403


async def test_search_and_pick_hotlink_credit_and_count(
    db: AsyncSession, unsplash_api: list[httpx.Request]
) -> None:
    with pytest.raises(unsplash.UnsplashOff, match="Admin, Integrations"):
        await unsplash.search(db, "montañas")
    assert unsplash_api == []
    await unsplash.save(db, {"access_key": KEY})

    found = await unsplash.search(db, "montañas")
    assert [p.id for p in found] == ["aa1", "bb2"]
    assert found[0].thumb_url.startswith("https://images.unsplash.com/photo-aa1?ixid=abc")
    assert "w=480" in found[0].thumb_url and found[0].author == "Mónica Ruiz"
    sent = unsplash_api[-1]
    assert sent.headers["host"] == "api.unsplash.com"
    assert sent.headers["authorization"] == f"Client-ID {KEY}"
    assert sent.url.params["query"] == "montañas" and sent.url.params["content_filter"] == "high"

    picked = (await unsplash.pick(db, "aa1")).stored()
    assert "w=1920" in picked["url"] and picked["color"] == "#26402A"
    utm = "?utm_source=radicle&utm_medium=referral"
    assert picked["author_url"] == f"https://unsplash.com/@monica{utm}"
    assert picked["source_url"] == f"https://unsplash.com/{utm}"
    assert [q.url.path for q in unsplash_api[-2:]] == ["/photos/aa1", "/photos/aa1/download"]


async def test_the_client_says_what_went_wrong(
    db: AsyncSession, unsplash_api: list[httpx.Request]
) -> None:
    await unsplash.save(db, {"access_key": KEY})
    with pytest.raises(ValidationFailed, match="what to look for"):
        await unsplash.search(db, "  ")
    with pytest.raises(ValidationFailed, match="not an Unsplash photo id"):
        await unsplash.pick(db, "../me")
    with pytest.raises(NotFound, match="Search again"):
        await unsplash.pick(db, "gone")
    await unsplash.save(db, {"access_key": "wrong-key"})
    with pytest.raises(unsplash.UnsplashFailed, match="rejected the access key"):
        await unsplash.search(db, "mar")
