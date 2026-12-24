"""RAD-191 (ADR 0070): the bugs and fixes of a project, to find what keeps breaking."""

from datetime import UTC, datetime

from httpx import AsyncClient

from tests.conftest import Actor, Clock, Team, new_ticket, patch_ticket
from tests.fake_github_api import FakeGitHubAPI
from tests.integration.test_github import connect
from tests.integration.test_github import gh as gh  # the fixture

API = "/api/v1"


async def fixes(client: AsyncClient, actor: Actor, **params: object) -> dict:
    r = await client.get(f"{API}/projects/PA/fixes", headers=actor.headers, params=params)
    assert r.status_code == 200, r.text
    return r.json()


async def move(client: AsyncClient, team: Team, key: str, status: str) -> None:
    body = {"to_status": status, "resolution": "done" if status == "Done" else None}
    r = await client.post(
        f"{API}/tickets/{key}/transitions", headers=team.member.headers, json=body
    )
    assert r.status_code == 200, r.text


async def comment(client: AsyncClient, team: Team, key: str, text: str) -> None:
    r = await client.post(
        f"{API}/tickets/{key}/comments", headers=team.member.headers, json={"body_md": text}
    )
    assert r.status_code == 201, r.text


async def test_what_counts_as_a_fix(client: AsyncClient, board: Team, gh: FakeGitHubAPI) -> None:
    m = board.member
    await new_ticket(client, m, title="A bug", type="bug")
    await new_ticket(client, m, title="Something new")
    await new_ticket(client, m, title="Arreglar el menú")
    await new_ticket(client, m, title="By tag", tags=["hotfix"])
    await new_ticket(client, m, title="By its pull request")
    gh.pull("feat: a button that says PA-2", branch="feat/pa-2")
    gh.pull("fix(cart): the coupon (PA-5)", branch="fix/coupon")
    await connect(client, board)

    found = await fixes(client, board.viewer)
    assert [f["key"] for f in found["items"]] == ["PA-5", "PA-4", "PA-3", "PA-1"]
    assert found["total"] == 4
    [pull] = found["items"][0]["pull_requests"]
    assert (pull["title"], pull["branch"]) == ("fix(cart): the coupon (PA-5)", "fix/coupon")
    page = await fixes(client, board.viewer, limit=1, offset=1)
    assert ([f["key"] for f in page["items"]], page["total"]) == (["PA-4"], 4)


async def test_what_says_why_it_happened(client: AsyncClient, board: Team, clock: Clock) -> None:
    clock.set(datetime(2026, 12, 1, 9, tzinfo=UTC))
    text = "The menu kept its own copy.\n\n![shot](attachment://x.png)\n\n" + "word " * 300
    key = (await new_ticket(client, board.member, type="bug", description_md=text))["key"]
    for n in range(4):
        clock.advance(minutes=1)
        await comment(client, board, key, f"Comment {n}")
    for status in ("In Progress", "QA Verified", "Done", "Reported"):
        clock.advance(hours=1)
        await move(client, board, key, status)
    [bug] = (await fixes(client, board.viewer))["items"]
    assert (
        bug["about"].startswith("The menu kept its own copy.\n\nword") and "![" not in bug["about"]
    )
    assert bug["about"].endswith("word…") and len(bug["about"]) <= 701
    assert bug["comments"] == ["Comment 1", "Comment 2", "Comment 3"]
    assert (bug["reopened"], bug["closed"], bug["status"]) == (1, False, "Reported")
    assert (await fixes(client, board.viewer, since="2026-12-02"))["total"] == 0
    assert (await fixes(client, board.viewer, since="2026-12-01"))["total"] == 1


async def test_restricted_tickets_and_strangers_stay_out(client: AsyncClient, board: Team) -> None:
    key = (await new_ticket(client, board.member, type="bug", title="A leak"))["key"]
    r = await client.post(
        f"{API}/projects/PA/security-levels",
        headers=board.admin.headers,
        json={"name": "Private"},
    )
    assert r.status_code == 201, r.text
    r = await patch_ticket(client, board.admin, key, security_level="Private")
    assert r.status_code == 200, r.text
    # Even for who can see it: what comes out of here is written in a page others read.
    assert (await fixes(client, board.admin))["items"] == []
    r = await client.get(f"{API}/projects/PA/fixes", headers=board.outsider.headers)
    assert r.status_code == 404
    r = await client.get(f"{API}/projects/PA/fixes?limit=0", headers=board.viewer.headers)
    assert r.status_code == 422


async def test_what_was_not_fixed_is_not_a_fix(client: AsyncClient, board: Team) -> None:
    key = (await new_ticket(client, board.member, type="bug"))["key"]
    for status, resolution in (("In Progress", None), ("QA Verified", None), ("Done", "wont_do")):
        r = await client.post(
            f"{API}/tickets/{key}/transitions",
            headers=board.member.headers,
            json={"to_status": status, "resolution": resolution},
        )
        assert r.status_code == 200, r.text
    assert (await fixes(client, board.viewer))["items"] == []
