"""GitHub from a ticket (RAD-198, ADR 0067): its issues and pull requests, and opening one."""

from typing import Any

import httpx
import pytest
from httpx import AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession

from radicle.platform.config import get_settings
from tests.conftest import Team, make_project, new_ticket, patch_ticket
from tests.fake_github_api import FakeGitHubAPI
from tests.integration.test_github import P, connect, items, read_again
from tests.integration.test_github import gh as gh  # the fixture
from tests.mcp.conftest import McpFor, error_text, payload
from tests.mcp.conftest import mcp_for as mcp_for

T = "/api/v1/tickets/PA-1/github"


async def on_ticket(client: AsyncClient, team: Team) -> dict[str, Any]:
    r = await client.get(T, headers=team.viewer.headers)
    assert r.status_code == 200, r.text
    found: dict[str, Any] = r.json()
    return found


async def test_links_and_unlinks_an_item_both_ways(
    client: AsyncClient, db: AsyncSession, board: Team, gh: FakeGitHubAPI
) -> None:
    await new_ticket(client, board.member, title="Coupons")
    assert await on_ticket(client, board) == {
        "items": [],
        "repos": [],
        "draft": {"title": "Coupons", "body": "Radicle: PA-1"},
    }
    issue = gh.issue("The cart loses its coupon")
    gh.issue("Export to CSV")
    await connect(client, board)
    for _ in range(2):  # twice is the same as once
        r = await client.post(
            T, headers=board.member.headers, json={"repo": "shop", "number": issue}
        )
        assert r.status_code == 200, r.text
    (mine,) = (await on_ticket(client, board))["items"]
    assert (mine["repo"], mine["number"], mine["state"]) == ("shop", issue, "open")
    (linked,) = await items(client, board, linked=True)
    assert [t["key"] for t in linked["tickets"]] == ["PA-1"]
    assert linked["tickets"][0]["status"]["category"] == "todo"

    # What happens on GitHub shows up on the ticket.
    gh.close(issue)
    await read_again(db)
    assert (await on_ticket(client, board))["items"][0]["state"] == "closed"

    r = await client.delete(f"{T}/shop/{issue}", headers=board.member.headers)
    assert r.status_code == 204
    assert (await on_ticket(client, board))["items"] == []
    assert len(await items(client, board)) == 2  # still in the project

    for body in ({"repo": "shop", "number": 99}, {"repo": "web", "number": 1}):
        r = await client.post(T, headers=board.member.headers, json=body)
        assert r.status_code == 404, r.text


async def test_a_ticket_that_moves_keeps_its_items(
    client: AsyncClient, board: Team, gh: FakeGitHubAPI
) -> None:
    await make_project(client, board.instance, "PZ")
    area = {"name": "Backend"}
    await client.post("/api/v1/projects/PZ/areas", headers=board.instance.headers, json=area)
    await new_ticket(client, board.member)
    gh.issue("The cart loses its coupon")
    await connect(client, board)
    admin = board.instance.headers
    await client.post(T, headers=admin, json={"repo": "shop", "number": 1})
    r = await client.post("/api/v1/tickets/PA-1/move", headers=admin, json={"target_project": "PZ"})
    assert r.status_code == 200, r.text
    url = "/api/v1/tickets/PZ-1/github"
    (mine,) = (await client.get(url, headers=admin)).json()["items"]
    assert [t["key"] for t in mine["tickets"]] == ["PZ-1"]
    # In PA nobody without access to PZ learns about it.
    assert (await items(client, board))[0]["tickets"] == []
    r = await client.delete(f"{url}/shop/1", headers=admin)
    assert r.status_code == 204 and (await client.get(url, headers=admin)).json()["items"] == []


async def test_who_can_link_and_open(client: AsyncClient, board: Team, gh: FakeGitHubAPI) -> None:
    await new_ticket(client, board.member)
    gh.issue("The cart loses its coupon")
    await connect(client, board)
    asked = len(gh.asked)
    for actor, status in ((board.viewer, 403), (board.outsider, 404)):
        r = await client.post(T, headers=actor.headers, json={"repo": "shop", "number": 1})
        assert r.status_code == status, r.text
        r = await client.delete(f"{T}/shop/1", headers=actor.headers)
        assert r.status_code == status
        r = await client.post(f"{T}/issues", headers=actor.headers, json={"repo": "shop"})
        assert r.status_code == status
    assert (await client.get(T, headers=board.outsider.headers)).status_code == 404
    assert len(gh.asked) == asked


async def test_opens_an_issue_that_leads_back_to_the_ticket(
    client: AsyncClient,
    db: AsyncSession,
    board: Team,
    gh: FakeGitHubAPI,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    await new_ticket(client, board.member, title="Coupons", description_md="They get **lost**.")
    gh.private = False
    await connect(client, board)
    here = await on_ticket(client, board)
    (there,) = here["repos"]
    assert there == {
        "repo": "shop",
        "full_name": "monica/shop",
        "private": False,
        "login": "monica",
    }
    # On one computer nobody else can open the link, so only the key goes.
    assert here["draft"]["body"] == "They get **lost**.\n\nRadicle: PA-1"

    r = await client.post(f"{T}/issues", headers=board.member.headers, json={"repo": "shop"})
    assert r.status_code == 201, r.text
    assert gh.issues[1]["title"] == "Coupons" and gh.issues[1]["body"] == here["draft"]["body"]
    assert [i["url"] for i in r.json()["items"]] == ["https://github.com/monica/shop/issues/1"]
    # It is ours: the next reading neither repeats it nor sends it to the Inbox.
    await read_again(db)
    assert len(await items(client, board)) == 1
    r = await client.get(f"{P}/inbox", headers=board.admin.headers)
    assert r.json()["items"] == []

    monkeypatch.setattr(get_settings(), "base_url", "https://radicle.example.com/")
    back = "Radicle: [PA-1](https://radicle.example.com/t/PA-1)"
    assert (await on_ticket(client, board))["draft"]["body"].endswith(back)
    sent = {"repo": "shop", "title": " Lost\n coupons ", "body": "Only this"}
    await client.post(f"{T}/issues", headers=board.member.headers, json=sent)
    assert (gh.issues[2]["title"], gh.issues[2]["body"]) == ("Lost coupons", "Only this")
    for title in ("   ", "x" * 257):
        body = {"repo": "shop", "title": title}
        r = await client.post(f"{T}/issues", headers=board.member.headers, json=body)
        assert r.status_code == 422
    gh.fails = httpx.Response(410)
    r = await client.post(f"{T}/issues", headers=board.member.headers, json={"repo": "shop"})
    assert r.status_code == 409 and r.json()["type"].endswith("/github_no_issues")
    assert len((await on_ticket(client, board))["items"]) == 2


async def test_a_restricted_ticket_never_goes_to_github(
    client: AsyncClient, board: Team, gh: FakeGitHubAPI
) -> None:
    await new_ticket(client, board.member, title="Payroll")
    await connect(client, board)
    level = {"name": "Private"}
    r = await client.post(f"{P}/security-levels", headers=board.admin.headers, json=level)
    assert r.status_code == 201, r.text
    await patch_ticket(client, board.admin, "PA-1", security_level="Private")
    r = await client.get(T, headers=board.member.headers)
    assert r.json()["draft"] is None
    r = await client.post(f"{T}/issues", headers=board.member.headers, json={"repo": "shop"})
    assert r.status_code == 409 and r.json()["type"].endswith("/github_restricted")
    assert gh.issues == {}


async def test_over_mcp(
    client: AsyncClient, board: Team, gh: FakeGitHubAPI, mcp_for: McpFor
) -> None:
    await new_ticket(client, board.member, title="Coupons")
    gh.pull("Pay by card", "feat/card")
    async with mcp_for(board.agent) as mcp:
        nothing = payload(await mcp.call_tool("list_github_items", {"project": "PA"}))
        assert "GitHub tab" in nothing["connected"] and nothing["items"] == []
        await connect(client, board)
        found = payload(await mcp.call_tool("list_github_items", {"project": "PA", "kind": "pr"}))
        assert found["connected"] == [{"repo": "shop", "full_name": "monica/shop", "problem": None}]
        assert [(i["number"], i["branch"], i["tickets"]) for i in found["items"]] == [
            (1, "feat/card", [])
        ]
        pr = {"ticket": "PA-1", "repo": "shop", "number": 1}
        linked = payload(await mcp.call_tool("link_github_item", pr))
        assert linked["items"][0]["tickets"] == ["PA-1"]
        assert payload(await mcp.call_tool("unlink_github_item", pr))["items"] == []
        missing = await mcp.call_tool("link_github_item", pr | {"number": 9})
        assert "doesn't have #9" in error_text(missing)
        opened = payload(
            await mcp.call_tool("open_github_issue", {"ticket": "PA-1", "repo": "shop"})
        )
        assert opened["items"][0]["url"] == "https://github.com/monica/shop/issues/2"
        no_repo = await mcp.call_tool("open_github_issue", {"ticket": "PA-1", "repo": "web"})
        assert "web" in error_text(no_repo)
