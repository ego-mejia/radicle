"""GitHub in a project (RAD-198, ADR 0067): connecting a repo and reading it."""

import logging
from typing import Any

import httpx
import pytest
from httpx import AsyncClient
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from radicle.docket.db.models import GitHubConnection
from radicle.platform.db.models import OutboxEvent
from tests.conftest import Team
from tests.fake_github_api import TOKEN, FakeGitHubAPI

P = "/api/v1/projects/PA"
REPO = f"{P}/repos/shop/github"


@pytest.fixture
async def gh(monkeypatch: pytest.MonkeyPatch, client: AsyncClient, board: Team) -> FakeGitHubAPI:
    """Project PA with the repo shop in its Context, not connected yet."""
    body = {"name": "shop", "url": "https://github.com/monica/shop.git"}
    r = await client.post(f"{P}/repos", headers=board.admin.headers, json=body)
    assert r.status_code == 201, r.text
    return FakeGitHubAPI().install(monkeypatch)


async def connect(client: AsyncClient, team: Team, token: str = TOKEN) -> httpx.Response:
    return await client.put(REPO, headers=team.admin.headers, json={"token": token})


async def told(db: AsyncSession) -> list[tuple[str, dict[str, Any]]]:
    query = select(OutboxEvent.payload).where(OutboxEvent.type == "github").order_by(OutboxEvent.id)
    return [(p["event"].removeprefix("github."), p["data"]) for p in await db.scalars(query)]


async def test_connects_with_a_token_that_never_comes_out(
    client: AsyncClient,
    db: AsyncSession,
    board: Team,
    gh: FakeGitHubAPI,
    caplog: pytest.LogCaptureFixture,
) -> None:
    caplog.set_level(logging.DEBUG)
    r = await client.get(f"{P}/github", headers=board.viewer.headers)
    (repo,) = r.json()["repos"]
    assert repo == {"name": "shop", "full_name": "monica/shop", "connection": None}
    assert r.json()["host"] == "github.com" and not r.json()["webhooks"]

    gh.issue("The cart loses its coupon")
    gh.pull("Pay by card", "feat/card")
    r = await connect(client, board)
    assert r.status_code == 200 and TOKEN not in r.text
    here = r.json()
    assert here["login"] == "monica" and here["private"] and not here["broad"]
    assert here["problem"] is None and here["synced_at"]
    kept = await db.scalar(select(GitHubConnection))
    assert kept is not None and TOKEN not in kept.token_encrypted
    r = await client.get(f"{P}/github", headers=board.admin.headers)
    assert TOKEN not in r.text and TOKEN not in caplog.text
    r = await client.get("/api/v1/audit", headers=board.instance.headers)
    assert "project.github_connect" in r.text and TOKEN not in r.text

    # What was there before connecting is not news.
    assert await told(db) == []


async def test_a_token_that_does_not_work_says_why(
    client: AsyncClient, db: AsyncSession, board: Team, gh: FakeGitHubAPI
) -> None:
    async def problem(token: str = TOKEN) -> str:
        r = await connect(client, board, token)
        assert r.status_code >= 400, r.text
        code: str = r.json()["type"].rsplit("/", 1)[1]
        return code

    assert await problem("not a token") == "validation_error"
    assert gh.asked == []
    assert await problem("github_pat_" + "b" * 40) == "github_token"
    for answer, code in (
        (httpx.Response(404), "github_access"),
        (httpx.Response(403), "github_access"),
        (httpx.Response(403, headers={"x-ratelimit-remaining": "0"}), "github_limited"),
        (httpx.Response(301), "github_moved"),
        (httpx.Response(410), "github_no_issues"),
        (httpx.Response(500), "github_failed"),
    ):
        gh.fails = answer
        assert await problem() == code
    gh.fails, gh.down = None, True
    assert await problem() == "github_unavailable"
    assert await db.scalar(select(GitHubConnection)) is None


async def test_warns_about_a_token_that_opens_every_repo(
    client: AsyncClient, board: Team, gh: FakeGitHubAPI
) -> None:
    gh.scopes, gh.private = "gist, repo", False
    here = (await connect(client, board)).json()
    assert here["broad"] and not here["private"]


async def test_only_a_project_admin_connects_and_a_member_sees(
    client: AsyncClient, board: Team, gh: FakeGitHubAPI
) -> None:
    for actor, status in ((board.member, 403), (board.outsider, 404), (board.agent, 403)):
        r = await client.put(REPO, headers=actor.headers, json={"token": TOKEN})
        assert r.status_code == status, r.text
    r = await client.patch(REPO, headers=board.admin.headers, json={"issues_to_inbox": False})
    assert r.status_code == 404 and r.json()["type"].endswith("/github_not_connected")
    assert (await connect(client, board)).status_code == 200
    for method, url in (("PATCH", REPO), ("DELETE", REPO)):
        body = {"json": {"issues_to_inbox": False}} if method == "PATCH" else {}
        r = await client.request(method, url, headers=board.member.headers, **body)
        assert r.status_code == 403, r.text
    r = await client.post(f"{REPO}/sync", headers=board.viewer.headers)
    assert r.status_code == 403
    for actor, status in ((board.outsider, 404), (board.viewer, 200)):
        assert (await client.get(f"{P}/github", headers=actor.headers)).status_code == status


async def test_a_repo_somewhere_else_can_not_connect(
    client: AsyncClient, board: Team, gh: FakeGitHubAPI
) -> None:
    body = {"name": "api", "url": "https://gitlab.com/monica/api"}
    await client.post(f"{P}/repos", headers=board.admin.headers, json=body)
    r = await client.get(f"{P}/github", headers=board.admin.headers)
    assert [x["name"] for x in r.json()["repos"]] == ["shop"]
    url = f"{P}/repos/api/github"
    r = await client.put(url, headers=board.admin.headers, json={"token": TOKEN})
    assert r.status_code == 422 and r.json()["type"].endswith("/github_other_host")


async def test_disconnecting_deletes_the_token_and_what_came(
    client: AsyncClient, db: AsyncSession, board: Team, gh: FakeGitHubAPI
) -> None:
    gh.issue("The cart loses its coupon")
    await connect(client, board)
    r = await client.delete(REPO, headers=board.admin.headers)
    assert r.status_code == 204
    assert await db.scalar(select(GitHubConnection)) is None
    r = await client.get(f"{P}/repos", headers=board.admin.headers)
    assert [x["name"] for x in r.json()["items"]] == ["shop"]  # still in the Context
