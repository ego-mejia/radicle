"""What is done with a branch (RAD-171, ADR 0084): its ticket, how it goes, and GitHub."""

from typing import Any

import httpx
from httpx import AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession

from tests.conftest import Team, make_project, new_ticket
from tests.fake_github_api import FakeGitHubAPI
from tests.integration.test_branches import B, rows, tree
from tests.integration.test_github import P, connect, items, read_again
from tests.integration.test_github import gh as gh  # the fixture

T = "/api/v1/tickets/PA-1/branches"


def code(r: httpx.Response) -> str:
    found: str = r.json()["type"].rsplit("/", 1)[1]
    return found


async def tell(
    client: AsyncClient, team: Team, *branches: dict[str, Any], role: str = "agent", **more: Any
) -> httpx.Response:
    body = {"branches": list(branches), **more}
    return await client.put(T, headers=team.by_role(role).headers, json=body)


async def test_an_agent_tells_how_it_goes_before_pushing(
    client: AsyncClient, db: AsyncSession, board: Team, gh: FakeGitHubAPI
) -> None:
    await new_ticket(client, board.member, title="Pay by card")
    r = await tell(
        client,
        board,
        {"branch": "feat/api", "title": "The API", "state": "ready", "added": 210, "removed": 4},
        {"branch": "feat/form", "title": "The form", "base": "feat/api"},
    )
    assert r.status_code == 200, r.text
    (group,) = await tree(client, board)
    (row,) = group["rows"]
    assert row["ticket"]["key"] == "PA-1" and row["active"] and row["state"] == "working"
    api, form = row["parts"]
    assert (api["title"], api["state"], api["stage"]) == ("The API", "ready", "ready")
    assert (form["title"], form["state"], form["stage"]) == ("The form", "working", "dev")
    assert form["base"] == "feat/api" and not form["on_github"] and form["url"] is None
    assert form["by"]["kind"] == "agent" and (row["added"], row["removed"]) == (210, 4)
    assert (await tree(client, board, "agent"))[0]["rows"][0]["mine"] and not row["mine"]

    # What it leaves out stays; what GitHub says wins once it is there.
    await tell(client, board, {"branch": "feat/api", "state": "working"})
    api = (await tree(client, board))[0]["rows"][0]["parts"][0]
    assert (api["title"], api["state"], api["added"]) == ("The API", "working", 210)
    gh.commit("feat/api", "feat: the API")
    await connect(client, board)
    await tell(client, board, {"branch": "feat/api", "state": "ready", "added": 999})
    api = (await tree(client, board))[0]["rows"][0]["parts"][0]
    assert api["on_github"] and (api["added"], api["ahead"]) == (10, 1)
    assert api["title"] == "The API" and api["state"] == "ready"

    # One that was thrown away on GitHub doesn't show, until someone starts it again.
    del gh.branches["feat/api"]
    await read_again(db)
    assert [p["branch"] for p in (await tree(client, board))[0]["rows"][0]["parts"]] == [
        "feat/form"
    ]
    await tell(client, board, {"branch": "feat/api"})
    assert len((await tree(client, board))[0]["rows"][0]["parts"]) == 2


async def test_what_can_not_be_told(client: AsyncClient, board: Team, gh: FakeGitHubAPI) -> None:
    await new_ticket(client, board.member, title="Pay by card")
    ok = {"branch": "feat/api"}
    assert (await tell(client, board, ok, role="viewer")).status_code == 403
    assert (await tell(client, board, ok, role="outsider")).status_code == 404
    assert (await tell(client, board)).status_code == 422
    for name in ("main", "-x", "a b", "../up"):
        r = await tell(client, board, {"branch": name})
        assert r.status_code == 422, r.text
    r = await tell(client, board, ok, repo="nope")
    assert code(r) == "repo_not_found"
    second = {"name": "docs", "url": "https://github.com/monica/docs"}
    await client.post(f"{P}/repos", headers=board.admin.headers, json=second)
    r = await tell(client, board, ok)
    assert r.status_code == 422 and "shop, docs" in r.json()["detail"]
    assert (await tell(client, board, ok, repo="docs")).status_code == 200
    for repo in ("shop", "docs"):
        await client.delete(f"{P}/repos/{repo}", headers=board.admin.headers)
    assert code(await tell(client, board, ok)) == "no_repo"


async def test_says_which_ticket_and_stage_a_branch_is_for(
    client: AsyncClient, db: AsyncSession, board: Team, gh: FakeGitHubAPI
) -> None:
    for title in ("Pay by card", "Coupons"):
        await new_ticket(client, board.member, title=title)
    gh.commit("feat/pa-1-card", "feat: pay")
    number = gh.pull("The card", "feat/pa-1-card")
    await connect(client, board)
    here = board.member.headers
    body = {"branch": "feat/pa-1-card", "ticket": "PA-2", "stage": "tests"}
    r = await client.patch(B, headers=here, json=body)
    assert r.status_code == 200, r.text
    row = rows((await tree(client, board))[0])["PA-2"]
    assert row["stage"] == "tests" and row["parts"][0]["stage_chosen"]
    (item,) = await items(client, board, kind="pr")
    assert item["number"] == number and "PA-2" in [t["key"] for t in item["tickets"]]

    # Radicle doesn't put back what someone took away, and works the stage out again.
    body = {"branch": "feat/pa-1-card", "ticket": None, "stage": None}
    assert (await client.patch(B, headers=here, json=body)).status_code == 200
    gh.commit("feat/pa-1-card", "feat: more")
    await read_again(db)
    row = rows((await tree(client, board))[0])["feat/pa-1-card"]
    assert row["ticket"] is None and row["stage"] == "review"

    # Dropping what was said goes back to what its name says.
    query = {"branch": "feat/pa-1-card"}
    r = await client.delete(B, headers=here, params=query)
    assert r.status_code == 204, r.text
    gh.commit("feat/pa-1-card", "feat: even more")
    await read_again(db)
    assert set(rows((await tree(client, board))[0])) == {"PA-1"}

    for headers, status in ((board.viewer.headers, 403), (board.outsider.headers, 404)):
        assert (await client.patch(B, headers=headers, json=body)).status_code == status
        r = await client.delete(B, headers=headers, params=query)
        assert r.status_code == status
    r = await client.patch(B, headers=here, json={"branch": "feat/nope", "ticket": "PA-1"})
    assert code(r) == "branch_not_found"
    r = await client.patch(B, headers=here, json={**query, "ticket": "PA-99"})
    assert r.status_code == 404
    await make_project(client, board.instance, "PB")
    ticket = {"type": "task", "title": "Other", "area": "Backend"}
    await client.post(
        "/api/v1/projects/PB/areas", headers=board.instance.headers, json={"name": "Backend"}
    )
    r = await client.post(
        "/api/v1/projects/PB/tickets", headers=board.instance.headers, json=ticket
    )
    assert r.status_code == 201, r.text
    body = {**query, "ticket": "PB-1"}
    r = await client.patch(B, headers=board.instance.headers, json=body)
    assert r.status_code == 422, r.text
