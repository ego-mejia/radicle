"""The branches of a project over MCP (RAD-171): the tree in the chat, telling how it goes and
what Radicle does on GitHub."""

from httpx import AsyncClient

from radicle.platform.mcp.views import VIEW
from radicle.platform.services import view_blocks
from tests.conftest import Team, new_ticket
from tests.fake_github_api import FakeGitHubAPI
from tests.integration.test_github import connect
from tests.integration.test_github import gh as gh  # the fixture
from tests.mcp.conftest import McpFor, error_text, payload

FORM = {"branch": "feat/form", "title": "The form", "base": "feat/pa-1-api"}


async def test_an_agent_follows_its_branches_from_the_chat(
    client: AsyncClient, board: Team, gh: FakeGitHubAPI, mcp_for: McpFor
) -> None:
    await new_ticket(client, board.member, title="Pay by card")
    async with mcp_for(board.agent) as mcp:
        empty = payload(await mcp.call_tool("list_branches", {"project": "PA", "lang": "es"}))
        assert empty["title"] == "Ramas · PA" and "report_branches" in empty["blocks"][0]["text"]

        gh.commit("feat/pa-1-api", "feat: the API")
        gh.commit("main", "docs: how to pay")
        await connect(client, board)
        told = payload(
            await mcp.call_tool("report_branches", {"ticket": "PA-1", "branches": [FORM]})
        )
        for block in told["blocks"]:
            view_blocks.validate(block)
        tiles, tree = told["blocks"]
        assert [i["value"] for i in tiles["items"]] == ["0 of 1", 0, 0, 1]
        (base,) = tree["bases"]
        assert tree["trunk"] == base["branch"] == "main"
        (row,) = base["rows"]
        assert row["key"] == "PA-1" and row["title"] == "Pay by card"
        api, form = row["parts"]
        assert (api["base"], api["behind"], api["stage"]) == ("main", 1, "plan")
        assert (form["base"], form["title"], form["active"]) == ("feat/pa-1-api", "The form", True)

        at = {"project": "PA", "branch": "feat/pa-1-api"}
        linked = payload(await mcp.call_tool("link_branch", at | {"stage": "tests"}))
        assert linked["stage"] == "tests" and linked["ticket"] == "PA-1"
        linked = payload(await mcp.call_tool("link_branch", at | {"stage": "auto", "ticket": ""}))
        assert linked["stage"] == "dev" and linked["ticket"] is None
        await mcp.call_tool("link_branch", at | {"ticket": "PA-1"})
        updated = payload(await mcp.call_tool("update_branch", at))
        assert updated["behind"] == 0
        opened = payload(await mcp.call_tool("open_pull_request", at))
        assert opened["pull"]["number"] == 1 and opened["title"] == "Pay by card (PA-1)"
        again = await mcp.call_tool("open_pull_request", at)
        assert again.is_error and "already has a pull request: #1" in error_text(again)


async def test_hosts_draw_the_tree(mcp_for: McpFor, board: Team) -> None:
    async with mcp_for(board.agent) as mcp:
        tools = {t.name: t for t in (await mcp.list_tools()).tools}
    for name in ("list_branches", "report_branches"):
        assert tools[name].meta["ui"]["resourceUri"] == VIEW
    for name in ("update_branch", "open_pull_request"):
        assert "confirm" in tools[name].description
