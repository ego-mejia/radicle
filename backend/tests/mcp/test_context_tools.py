"""A project's Context over MCP: link repos, read them back, and the errors."""

from tests.conftest import Team
from tests.mcp.conftest import McpFor, error_text, payload

REPO = {
    "project": "PA",
    "name": "radicle",
    "url": "https://github.com/example/radicle",
    "note": "Backend and web app",
    "reads": ["CLAUDE.md"],
}


async def test_context_round_trip(board: Team, mcp_for: McpFor) -> None:
    async with mcp_for(board.admin) as mcp:
        empty = payload(await mcp.call_tool("get_project_context", {"project": "PA"}))
        assert empty["repos"] == [] and empty["how_to_use"] == "No repos linked yet."
        repo = payload(await mcp.call_tool("add_repo", REPO))
        assert repo["default_branch"] == "main" and repo["reads"] == ["CLAUDE.md"]
        changed = payload(
            await mcp.call_tool(
                "update_repo",
                {"project": "PA", "repo": "radicle", "changes": {"local_path": "~/code/radicle"}},
            )
        )
        assert changed["local_path"] == "~/code/radicle"
    async with mcp_for(board.agent) as mcp:
        context = payload(await mcp.call_tool("get_project_context", {"project": "PA"}))
        assert [r["name"] for r in context["repos"]] == ["radicle"]
        assert "reads" in context["how_to_use"]
        project = payload(await mcp.call_tool("get_project", {"project": "PA"}))
        assert project["repos"][0]["url"] == "https://github.com/example/radicle"
    async with mcp_for(board.admin) as mcp:
        gone = payload(await mcp.call_tool("remove_repo", {"project": "PA", "repo": "radicle"}))
        assert gone == {"removed": "radicle", "project": "PA"}


async def test_context_errors(board: Team, mcp_for: McpFor) -> None:
    async with mcp_for(board.agent) as mcp:
        denied = error_text(await mcp.call_tool("add_repo", REPO))
        assert "permission" in denied.lower() or "admin" in denied.lower()
    async with mcp_for(board.admin) as mcp:
        token = error_text(
            await mcp.call_tool("add_repo", {**REPO, "url": "https://x:secret@github.com/a/b"})
        )
        assert "never credentials" in token
        missing = error_text(
            await mcp.call_tool(
                "update_repo", {"project": "PA", "repo": "nope", "changes": {"note": "x"}}
            )
        )
        assert "nope" in missing
        empty = error_text(
            await mcp.call_tool("update_repo", {"project": "PA", "repo": "x", "changes": {}})
        )
        assert "at least one field" in empty
