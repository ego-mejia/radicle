"""The branches of a project's repos (RAD-171, ADR 0084): reading them, and the tree."""

from datetime import timedelta
from typing import Any

import pytest
from httpx import AsyncClient
from sqlalchemy import select, update
from sqlalchemy.ext.asyncio import AsyncSession

from radicle.docket.db.models import GitHubConnection, ProjectRepo, RepoBranch
from radicle.docket.services import branch_sync
from radicle.platform.db.models.base import utcnow
from tests.conftest import Team, new_ticket
from tests.fake_github_api import FakeGitHubAPI
from tests.integration.test_github import P, connect, read_again
from tests.integration.test_github import gh as gh  # the fixture
from tests.integration.test_restricted import restrict

B = f"{P}/branches"


async def tree(client: AsyncClient, team: Team, role: str = "viewer") -> list[dict[str, Any]]:
    """The groups of the only repo."""
    r = await client.get(B, headers=team.by_role(role).headers)
    assert r.status_code == 200, r.text
    (repo,) = r.json()["repos"]
    found: list[dict[str, Any]] = repo["groups"]
    return found


def rows(group: dict[str, Any]) -> dict[str, dict[str, Any]]:
    return {(r["ticket"] or {}).get("key") or r["parts"][0]["branch"]: r for r in group["rows"]}


async def test_says_which_branch_each_one_comes_from(
    client: AsyncClient, db: AsyncSession, board: Team, gh: FakeGitHubAPI
) -> None:
    for title in ("Pay by card", "Coupons"):
        await new_ticket(client, board.member, title=title)
    gh.commit("feat/pa-1-api", "feat: charge a card")
    gh.commit("feat/pa-1-api", "test: charge a card", lines=5)
    gh.commit("feat/pa-1-form", "feat: the form", base="feat/pa-1-api")
    gh.commit("fix/coupons", "fix: keep the coupon (PA-2)")
    gh.commit("main", "docs: how to pay")
    gh.branches["left/empty"] = gh.branches["main"]
    await connect(client, board)

    (main,) = await tree(client, board)
    assert main["base"] == "main" and main["trunk"] and not main["merged"]
    assert set(rows(main)) == {"PA-1", "PA-2"}
    card = rows(main)["PA-1"]
    api, form = card["parts"]
    assert (api["branch"], api["base"], api["ahead"], api["behind"]) == (
        "feat/pa-1-api",
        "main",
        2,
        1,
    )
    assert (form["branch"], form["base"], form["ahead"], form["behind"]) == (
        "feat/pa-1-form",
        "feat/pa-1-api",
        1,
        0,
    )
    assert (card["added"], card["removed"]) == (25, 3)
    assert [c["message"] for c in api["commits"]] == ["test: charge a card", "feat: charge a card"]
    assert api["url"] == "https://github.com/monica/shop/tree/feat/pa-1-api"
    assert card["active"] and card["state"] == "working" and card["stage"] == "plan"
    # The commit names it, not the branch.
    assert rows(main)["PA-2"]["ticket"]["title"] == "Coupons"

    # Nothing moved, so nothing is asked again; then the base of one does.
    gh.asked.clear()
    await read_again(db)
    assert not [a for a in gh.asked if "/compare/" in a]
    gh.commit("feat/pa-1-api", "feat: refunds")
    await read_again(db)
    assert rows((await tree(client, board))[0])["PA-1"]["parts"][1]["behind"] == 1


async def test_still_comes_from_a_branch_that_moved_on(
    client: AsyncClient, db: AsyncSession, board: Team, gh: FakeGitHubAPI
) -> None:
    def bases(group: dict[str, Any]) -> dict[str, str]:
        return {p["branch"]: p["base"] for r in group["rows"] for p in r["parts"]}

    gh.commit("feat/api", "feat: the api")
    gh.commit("feat/form", "feat: the form", base="feat/api")
    # The review of this one asked for more before anyone read the repo.
    gh.commit("feat/cart", "feat: the cart")
    gh.pull("The cart", "feat/cart")
    gh.commit("feat/coupons", "feat: coupons in the cart", base="feat/cart")
    gh.commit("feat/cart", "fix: what the review says")
    await connect(client, board)
    expected = {"feat/form": "feat/api", "feat/coupons": "feat/cart"}
    expected |= {"feat/api": "main", "feat/cart": "main"}
    assert bases((await tree(client, board))[0]) == expected

    # Both move, and one also brings the main branch.
    gh.commit("main", "docs: how to pay")
    gh.commit("feat/api", "Merge main into feat/api", "main")
    gh.commit("feat/form", "feat: errors in the form")
    await read_again(db)
    assert bases((await tree(client, board))[0]) == expected


async def test_a_wave_gathers_its_tickets(
    client: AsyncClient, db: AsyncSession, board: Team, gh: FakeGitHubAPI
) -> None:
    for title in ("Cart", "Pay", "Emails", "Refunds"):
        await new_ticket(client, board.member, title=title, milestone="V1")
    blocks = {"type": "blocks", "target": "PA-4"}
    r = await client.post("/api/v1/tickets/PA-1/links", headers=board.member.headers, json=blocks)
    assert r.status_code == 201, r.text
    wave = "feat/v1-wave-1"
    gh.commit("feat/cart", "feat: the cart")
    cart = gh.pull("The cart (PA-1)", "feat/cart", base=wave)
    gh.commit(wave, "Merge the cart", "feat/cart")
    gh.close(cart, merged=True)
    gh.commit("feat/pay", "feat: pay (PA-2)", base=wave)
    gh.pull("Pay by card (PA-2)", "feat/pay", base=wave)
    # It moved on after feat/more started, and nobody opened a pull request of that one.
    gh.commit("feat/more", "wip: something else", base=wave)
    gh.commit(wave, "Merge the menu")
    del gh.branches["feat/cart"]
    await connect(client, board)

    first = (await tree(client, board))[0]
    assert (first["base"], first["trunk"], first["milestone"], first["wave"]) == (
        wave,
        False,
        "V1",
        1,
    )
    found = rows(first)
    assert set(found) == {"PA-1", "PA-2", "feat/more"}
    assert found["PA-1"]["state"] == "merged" and found["PA-1"]["stage"] is None
    assert found["PA-1"]["parts"][0]["pull"]["number"] == cart
    assert found["feat/more"]["parts"][0]["base"] == wave
    # PA-4 waits for the next wave, so only PA-3 is left to start in this one.
    assert [t["key"] for t in first["waiting"]] == ["PA-3"]
    assert (first["done"], first["total"]) == (1, 4)

    # Once the wave is in the main branch, it is over.
    final = gh.pull("Wave 1", wave)
    gh.commit("main", "Merge wave 1", wave)
    gh.close(final, merged=True)
    await read_again(db)
    groups = await tree(client, board)
    assert [(g["base"], g["merged"]) for g in groups] == [("main", False), (wave, True)]
    assert set(rows(groups[0])) == {"feat/more"}
    assert groups[1]["pull"]["number"] == final


async def test_the_stage_comes_from_the_pull_request_and_the_ticket(
    client: AsyncClient, db: AsyncSession, board: Team, gh: FakeGitHubAPI
) -> None:
    await new_ticket(client, board.member, title="Pay by card")
    sha = gh.commit("feat/pa-1-card", "feat: pay")
    await connect(client, board)

    async def stage(role: str = "viewer") -> str:
        found: str = (await tree(client, board, role))[0]["rows"][0]["stage"]
        return found

    async def after(**pull: Any) -> str:
        gh.pulls[number].update(pull)
        gh.change(number)
        await read_again(db)
        return await stage()

    assert await stage() == "plan"  # its ticket is in To Do
    r = await client.post(
        "/api/v1/tickets/PA-1/transitions",
        headers=board.member.headers,
        json={"to_status": "In Progress"},
    )
    assert r.status_code == 200, r.text
    assert await stage() == "dev"
    number = gh.pull("Pay by card", "feat/pa-1-card")
    assert await after() == "review"
    gh.checks[sha] = [None]
    assert await after() == "tests"
    # A run that ends doesn't change the pull request.
    gh.checks[sha] = ["failure", "success"]
    await read_again(db)
    assert await stage() == "tests"
    gh.checks[sha] = ["success"]
    assert await after() == "ready"
    assert await after(requested_reviewers=[{"login": "monica"}]) == "review"
    gh.reviews[number] = [("tomas", "APPROVED"), ("monica", "CHANGES_REQUESTED")]
    assert await after(requested_reviewers=[]) == "dev"
    gh.reviews[number].append(("monica", "APPROVED"))
    assert await after() == "ready"
    assert await after(mergeable="dirty") == "dev"
    part = (await tree(client, board))[0]["rows"][0]["parts"][0]
    assert part["conflicts"] and part["checks"] == "passing" and part["review"] == "approved"


async def test_a_pull_request_from_a_fork_keeps_its_owner(
    client: AsyncClient, board: Team, gh: FakeGitHubAPI
) -> None:
    gh.commit("feat/cart", "feat: the cart")
    for title, repo in (("From a fork", {"id": 7}), ("From a fork that is gone", None)):
        number = gh.pull(title, "main")
        gh.pulls[number]["head"] |= {"label": "ana-dev:main", "repo": repo}
        gh.pulls[number]["base"] |= {"repo": {"id": 1}}
    await connect(client, board)
    (main,) = await tree(client, board)
    parts = [p for r in main["rows"] for p in r["parts"]]
    assert sorted((p["branch"], p["base"], p["stage"]) for p in parts) == [
        ("ana-dev:main", "main", "review"),
        ("ana-dev:main", "main", "review"),
        ("feat/cart", "main", "dev"),
    ]


async def test_old_branches_are_counted_and_gone_ones_leave(
    client: AsyncClient, db: AsyncSession, board: Team, gh: FakeGitHubAPI
) -> None:
    gh.commit("feat/old", "feat: long ago")
    gh.commit("feat/new", "feat: today")
    gh.commit("feat/gone", "feat: thrown away")
    await connect(client, board)
    month = utcnow() - timedelta(days=40)
    await db.execute(
        update(RepoBranch).where(RepoBranch.name == "feat/old").values(changed_at=month)
    )
    del gh.branches["feat/gone"]
    await read_again(db)
    r = await client.get(B, headers=board.viewer.headers)
    (repo,) = r.json()["repos"]
    assert repo["older"] == 1 and repo["connected"] and repo["full_name"] == "monica/shop"
    assert set(rows(repo["groups"][0])) == {"feat/new"}
    names = set(await db.scalars(select(RepoBranch.name)))
    assert names == {"feat/old", "feat/new"}


async def test_reads_a_few_at_a_time_and_goes_on(
    client: AsyncClient,
    db: AsyncSession,
    board: Team,
    gh: FakeGitHubAPI,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setattr(branch_sync, "COMPARES", 2)
    for i in range(3):
        gh.commit(f"feat/{i}", f"feat: {i}")
    await connect(client, board)
    assert len((await tree(client, board))[0]["rows"]) == 2
    await read_again(db)
    assert len((await tree(client, board))[0]["rows"]) == 3


async def test_the_main_branch_is_the_one_github_says(
    client: AsyncClient, db: AsyncSession, board: Team, gh: FakeGitHubAPI
) -> None:
    await db.execute(update(ProjectRepo).values(default_branch="master"))
    gh.commit("feat/card", "feat: pay")
    await connect(client, board)
    r = await client.get(B, headers=board.viewer.headers)
    assert r.json()["repos"][0]["trunk"] == "main"
    kept = await db.scalar(select(GitHubConnection))
    assert kept is not None and kept.problem is None


async def test_a_restricted_ticket_does_not_show(
    client: AsyncClient, board: Team, gh: FakeGitHubAPI
) -> None:
    await new_ticket(client, board.admin, title="The secret deal")
    gh.commit("feat/pa-1-deal", "feat: something")
    await connect(client, board)
    told = {"branches": [{"branch": "feat/not-pushed", "title": "The secret form"}]}
    url = "/api/v1/tickets/PA-1/branches"
    assert (await client.put(url, headers=board.admin.headers, json=told)).status_code == 200
    level = {"name": "Legal confidencial", "include_participants": False}
    r = await client.post(f"{P}/security-levels", headers=board.admin.headers, json=level)
    assert r.status_code == 201, r.text
    r = await restrict(client, board, "PA-1")
    assert r.status_code == 200, r.text
    text = (await client.get(B, headers=board.viewer.headers)).text
    assert "secret" not in text and "not-pushed" not in text
    (row,) = (await tree(client, board))[0]["rows"]
    assert row["ticket"] is None and row["parts"][0]["branch"] == "feat/pa-1-deal"
    assert "The secret form" in (await client.get(B, headers=board.admin.headers)).text


async def test_only_members_see_them(client: AsyncClient, board: Team, gh: FakeGitHubAPI) -> None:
    assert (await client.get(B, headers=board.outsider.headers)).status_code == 404
    r = await client.get(B, headers=board.viewer.headers, params={"repo": "nope"})
    assert r.status_code == 404 and r.json()["type"].endswith("/repo_not_found")
    (repo,) = (await client.get(B, headers=board.viewer.headers)).json()["repos"]
    assert repo["groups"] == [] and not repo["connected"]
