"""Covers over MCP (RAD-186): the catalog, Unsplash photos and putting one on a page."""

import pytest
from httpx import AsyncClient

from tests.conftest import Team
from tests.integration.folio_helpers import API, agent_can_write
from tests.integration.unsplash_helpers import KEY, fake_unsplash
from tests.mcp.conftest import error_text, folio_mcp, payload


@pytest.fixture
async def page(client: AsyncClient, team: Team) -> str:
    i = team.instance.headers
    await client.post(f"{API}/spaces", headers=i, json={"key": "eng", "name": "Ingeniería"})
    await agent_can_write(client, team, "eng")
    body = {"space": "eng", "kind": "page", "title": "Onboarding"}
    r = await client.post(f"{API}/nodes", headers=i, json=body)
    return str(r.json()["id"])


async def test_an_agent_picks_a_cover_and_removes_it(
    client: AsyncClient, team: Team, page: str
) -> None:
    async with folio_mcp(client, team.agent) as folio:
        listed = payload(await folio.call_tool("list_covers"))
        assert "gradient-lime" in listed["covers"] and listed["unsplash"] is False
        args = {"id": page, "cover": "gradient-lime"}
        assert payload(await folio.call_tool("set_cover", args))["cover"]["preset"] == args["cover"]
        assert payload(await folio.call_tool("set_cover", {"id": page}))["cover"] is None


async def test_an_agent_uses_an_unsplash_photo(
    client: AsyncClient, team: Team, page: str, monkeypatch: pytest.MonkeyPatch
) -> None:
    fake_unsplash(monkeypatch)
    i = team.instance.headers
    await client.put("/api/v1/admin/unsplash", headers=i, json={"access_key": KEY})
    async with folio_mcp(client, team.agent) as folio:
        found = payload(await folio.call_tool("list_covers", {"photos": "montañas"}))
        assert found["photos"][0]["author"] == "Mónica Ruiz"
        args = {"id": page, "photo_id": found["photos"][0]["id"]}
        cover = payload(await folio.call_tool("set_cover", args))["cover"]
    assert cover["kind"] == "unsplash" and cover["credit"]["author"] == "Mónica Ruiz"


async def test_a_cover_says_what_to_fix(client: AsyncClient, team: Team, page: str) -> None:
    async with folio_mcp(client, team.agent) as folio:
        both = {"id": page, "space": "eng", "cover": "color-lime"}
        assert "one of them" in error_text(await folio.call_tool("set_cover", both))
        unknown = {"id": page, "cover": "gradient-nope"}
        assert "Unknown cover" in error_text(await folio.call_tool("set_cover", unknown))
        # Only the space's admins choose its cover.
        text = error_text(
            await folio.call_tool("set_cover", {"space": "eng", "cover": "color-ink"})
        )
        assert "admin" in text.lower()
