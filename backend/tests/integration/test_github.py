"""GitHub in a project (RAD-198, ADR 0067): connecting a repo and reading it."""

import hashlib
import hmac
import logging
from typing import Any

import httpx
import pytest
from httpx import AsyncClient
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from radicle.docket.db.models import GitHubConnection
from radicle.docket.services import github_api, github_sync
from radicle.platform.config import get_settings
from radicle.platform.db.models import OutboxEvent
from radicle.platform.services import events
from tests.conftest import Team, new_ticket, run_jobs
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


async def items(client: AsyncClient, team: Team, **params: Any) -> list[dict[str, Any]]:
    r = await client.get(f"{P}/github/items", headers=team.viewer.headers, params=params)
    assert r.status_code == 200, r.text
    found: list[dict[str, Any]] = r.json()["items"]
    return found


async def read_again(db: AsyncSession) -> None:
    await github_sync.sync_every(db)
    ran = await run_jobs(db)
    assert github_sync.ONE in ran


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

    pr, issue = await items(client, board)
    assert (pr["kind"], pr["number"], pr["branch"], pr["base"]) == ("pr", 2, "feat/card", "main")
    assert issue["title"] == "The cart loses its coupon" and issue["author"] == "monica"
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
    for method, url in (("PATCH", REPO), ("DELETE", REPO), ("POST", f"{REPO}/webhook")):
        body = {"json": {"issues_to_inbox": False}} if method == "PATCH" else {}
        r = await client.request(method, url, headers=board.member.headers, **body)
        assert r.status_code == 403, r.text
    r = await client.post(f"{REPO}/sync", headers=board.viewer.headers)
    assert r.status_code == 403
    for url in (f"{P}/github", f"{P}/github/items"):
        assert (await client.get(url, headers=board.outsider.headers)).status_code == 404
        assert (await client.get(url, headers=board.viewer.headers)).status_code == 200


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


async def test_a_repo_whose_url_changes_asks_to_connect_again(
    client: AsyncClient, db: AsyncSession, board: Team, gh: FakeGitHubAPI
) -> None:
    gh.issue("The cart loses its coupon")
    await connect(client, board)
    repo = f"{P}/repos/shop"
    other = {"url": "https://github.com/monica/web"}
    await client.patch(repo, headers=board.admin.headers, json=other)
    gh.asked.clear()
    await read_again(db)
    r = await client.get(f"{P}/github", headers=board.viewer.headers)
    assert r.json()["repos"][0]["connection"]["problem"] == "github_other_repo"
    assert gh.asked == []
    # The same repo with another way to write it changes nothing; another one starts over.
    same = {"url": "git@github.com:Monica/Shop.git"}
    await client.patch(repo, headers=board.admin.headers, json=same)
    assert (await connect(client, board)).json()["problem"] is None
    assert len(await items(client, board)) == 1
    gh.id, gh.issues = 2, {}
    await connect(client, board)
    assert await items(client, board) == []


async def test_disconnecting_deletes_the_token_and_what_came(
    client: AsyncClient, db: AsyncSession, board: Team, gh: FakeGitHubAPI
) -> None:
    gh.issue("The cart loses its coupon")
    await connect(client, board)
    r = await client.delete(REPO, headers=board.admin.headers)
    assert r.status_code == 204
    assert await db.scalar(select(GitHubConnection)) is None
    assert await items(client, board) == []
    r = await client.get(f"{P}/repos", headers=board.admin.headers)
    assert [x["name"] for x in r.json()["items"]] == ["shop"]  # still in the Context


async def test_finds_items_by_kind_state_ticket_and_text(
    client: AsyncClient, board: Team, gh: FakeGitHubAPI
) -> None:
    ticket = await new_ticket(client, board.member)
    first = gh.issue("The cart loses its coupon")
    gh.issue("Export to CSV")
    gh.pull(f"Pay by card ({ticket['key']})", "feat/card")
    gh.close(first)
    await connect(client, board)

    async def numbers(**params: Any) -> list[int]:
        return [i["number"] for i in await items(client, board, **params)]

    assert await numbers() == [1, 3, 2]
    assert await numbers(kind="pr") == [3]
    assert await numbers(state="closed") == [1]
    assert await numbers(linked=True) == [3]
    assert await numbers(linked=False) == [1, 2]
    assert await numbers(q="csv") == [2]
    assert await numbers(q="#3") == [3]
    assert await numbers(repo="shop", state="open") == [3, 2]
    (pr,) = await items(client, board, kind="pr")
    assert [t["key"] for t in pr["tickets"]] == [ticket["key"]]

    url, headers = f"{P}/github/items", board.viewer.headers
    r = await client.get(url, headers=headers, params={"limit": 2})
    r = await client.get(url, headers=headers, params={"cursor": r.json()["next_cursor"]})
    assert [i["number"] for i in r.json()["items"]] == [2] and r.json()["next_cursor"] is None
    r = await client.get(url, headers=headers, params={"cursor": "x"})
    assert r.status_code == 422


async def test_an_old_open_pull_request_also_links_by_its_branch(
    client: AsyncClient, board: Team, gh: FakeGitHubAPI, monkeypatch: pytest.MonkeyPatch
) -> None:
    ticket = await new_ticket(client, board.member)
    monkeypatch.setattr(github_api, "PER_PAGE", 1)  # only the last one comes with the list
    old = gh.pull("Pay by card", f"feat/{ticket['key'].lower()}-card")
    gh.pull("Export to CSV", "feat/csv")
    await connect(client, board)
    (pr,) = await items(client, board, linked=True)
    assert (pr["number"], pr["branch"]) == (old, "feat/pa-1-card")
    assert f"GET /repos/monica/shop/pulls/{old}" in gh.asked


async def test_reads_only_what_changed_and_tells_what_happened(
    client: AsyncClient, db: AsyncSession, board: Team, gh: FakeGitHubAPI
) -> None:
    old = gh.issue("An old one", state="closed")
    pr = gh.pull("Pay by card", "feat/card")
    await connect(client, board)
    gh.asked.clear()
    await read_again(db)
    assert await told(db) == []
    # Nothing new: what changed since the last one, and the branches.
    assert [a.split("?")[0].rsplit("/", 1)[1] for a in gh.asked] == ["issues", "branches"]
    assert "since=2026-12-24T10%3A02%3A00Z" in gh.asked[0]

    gh.branches |= {"main": "b" * 40, "feat/csv": "c" * 40}
    gh.close(pr, merged=True)
    gh.change(old, title="An old one, with a comment")
    gone = gh.pull("In and out", "fix/typo")
    gh.close(gone)
    issue = gh.issue("Export to CSV")
    await read_again(db)
    said = await told(db)
    assert [(name, d.get("number"), d.get("merged")) for name, d in said if "number" in d] == [
        ("pr_closed", pr, True),
        ("pr_opened", gone, None),
        ("pr_closed", gone, False),
        ("issue_opened", issue, None),
    ]
    pushes = {(d["branch"], d["sha"][0]) for name, d in said if name == "push"}
    assert pushes == {("main", "b"), ("feat/csv", "c")}
    (merged,) = await items(client, board, state="merged")
    assert merged["number"] == pr and merged["closed_at"]
    await read_again(db)
    assert len(await told(db)) == len(said)  # each thing once


async def test_the_events_go_out_with_their_project(
    client: AsyncClient, db: AsyncSession, board: Team, gh: FakeGitHubAPI
) -> None:
    assert {"github.push", "github.pr_opened", "github.pr_closed", "github.issue_opened"} <= set(
        events.public_events()
    )
    heard: list[events.PublicEvent] = []

    async def hear(_: AsyncSession, __: OutboxEvent, published: list[events.PublicEvent]) -> None:
        heard.extend(published)

    events._subscribers.append(hear)
    try:
        await connect(client, board)
        gh.branches["main"] = "b" * 40
        gh.pull("Pay by card", "feat/card")
        await read_again(db)
        gh.close(1, merged=True)
        await read_again(db)
    finally:
        events._subscribers.remove(hear)
    mine = [e for e in heard if e.name.startswith("github.")]
    assert [e.summary for e in mine] == [
        "monica/shop #1, pull request opened: Pay by card",
        "monica/shop: new commits in main",
        "monica/shop #1, pull request merged: Pay by card",
    ]
    assert all(e.scope == {"app": "docket", "project": "PA"} for e in mine)


async def test_a_new_issue_goes_into_the_inbox_once(
    client: AsyncClient, db: AsyncSession, board: Team, gh: FakeGitHubAPI
) -> None:
    ticket = await new_ticket(client, board.member)
    await connect(client, board)
    gh.issue("Export *all* to CSV", body="<b>Please</b> ![x](http://t.test/p.png)")
    gh.issue("The cart fails", labels=[{"name": "type: bug"}])
    gh.issue(f"Already ours ({ticket['key']})")
    gh.close(gh.issue("Opened by mistake"))
    await read_again(db)
    await read_again(db)

    async def inbox() -> dict[str, dict[str, Any]]:
        r = await client.get(f"{P}/inbox", headers=board.admin.headers)
        return {t["title"]: t for t in r.json()["items"]}

    drafts = await inbox()
    assert set(drafts) == {"Export *all* to CSV", "The cart fails"}
    assert drafts["The cart fails"]["classification"] == "complaint"
    key = drafts["Export *all* to CSV"]["key"]
    draft = (await client.get(f"/api/v1/tickets/{key}", headers=board.admin.headers)).json()
    assert draft["submitter_name"] == "monica" and draft["origin"] == "user"
    # Someone else's text: as typed, not as markdown.
    assert r"\<b\>Please" in draft["description_md"] and r"\!\[x\]" in draft["description_md"]
    assert "[monica/shop#1](https://github.com/monica/shop/issues/1)" in draft["description_md"]
    linked = await items(client, board, q="csv")
    assert [t["key"] for t in linked[0]["tickets"]] == [key]

    r = await client.patch(REPO, headers=board.admin.headers, json={"issues_to_inbox": False})
    assert r.json()["issues_to_inbox"] is False
    gh.issue("Not for the Inbox")
    await read_again(db)
    assert len(await inbox()) == 2 and len(await items(client, board)) == 5


async def test_keeps_what_went_wrong_and_leaves_a_dead_token_alone(
    client: AsyncClient, db: AsyncSession, board: Team, gh: FakeGitHubAPI
) -> None:
    await connect(client, board)
    gh.fails = httpx.Response(429)
    await read_again(db)

    async def connection() -> dict[str, Any]:
        r = await client.get(f"{P}/github", headers=board.viewer.headers)
        found: dict[str, Any] = r.json()["repos"][0]["connection"]
        return found

    here = await connection()
    assert here["problem"] == "github_limited" and "tries again" in here["problem_detail"]
    r = await client.post(f"{REPO}/sync", headers=board.member.headers)
    assert r.status_code == 409 and r.json()["type"].endswith("/github_limited")

    gh.fails = httpx.Response(401)
    await read_again(db)
    assert (await connection())["problem"] == "github_token"
    gh.asked.clear()
    await github_sync.sync_every(db)
    assert github_sync.ONE not in await run_jobs(db) and gh.asked == []

    gh.fails = None
    assert (await connect(client, board)).json()["problem"] is None  # the token changes
    gh.issue("Export to CSV")
    r = await client.post(f"{REPO}/sync", headers=board.member.headers)
    assert r.status_code == 200 and len(await items(client, board)) == 1


async def test_github_can_call_when_something_changes(
    client: AsyncClient,
    db: AsyncSession,
    board: Team,
    gh: FakeGitHubAPI,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    await connect(client, board)
    r = await client.post(f"{REPO}/webhook", headers=board.admin.headers)
    assert r.status_code == 422 and r.json()["type"].endswith("/github_webhook_local")
    monkeypatch.setattr(get_settings(), "base_url", "https://radicle.example.com")
    r = await client.post(f"{REPO}/webhook", headers=board.admin.headers)
    url, secret = r.json()["url"], r.json()["secret"]
    assert url.startswith("https://radicle.example.com/api/v1/hooks/github/")
    r = await client.get(f"{P}/github", headers=board.admin.headers)
    assert r.json()["webhooks"] and r.json()["repos"][0]["connection"]["webhook"]
    assert secret not in r.text

    gh.issue("Export to CSV")
    path, body = url.removeprefix("https://radicle.example.com"), b'{"action": "opened"}'
    signature = "sha256=" + hmac.new(secret.encode(), body, hashlib.sha256).hexdigest()
    other = path.rsplit("/", 1)[0] + "/00000000-0000-0000-0000-000000000009"
    for to, sent in ((path, ""), (path, "sha256=" + "0" * 64), (other, signature)):
        r = await client.post(to, content=body, headers={"X-Hub-Signature-256": sent})
        assert r.status_code == 401
    assert github_sync.ONE not in await run_jobs(db)
    r = await client.post(path, content=body, headers={"X-Hub-Signature-256": signature})
    assert r.status_code == 202
    assert github_sync.ONE in await run_jobs(db)
    assert len(await items(client, board)) == 1
