"""A project's Context over MCP: the repos linked to it and the files to read first."""

from typing import Annotated, Any
from urllib.parse import quote

from mcp.server.mcpserver import Context, MCPServer
from pydantic import BaseModel, ConfigDict, Field

from radicle.docket.mcp.tools.common import APIErrorMessage
from radicle.platform.mcp.api import api

Project = Annotated[str, Field(description="Project key, e.g. PA")]
Repo = Annotated[str, Field(description="Repo name in the project's Context")]
HOW_TO_USE = (
    "Each repo holds part of this project's code. Read the files in `reads` first, from "
    "`local_path` when it exists on this machine, or else from `url` at `default_branch`."
)


class RepoChanges(BaseModel):
    """Fields to change. Omit a field to keep it; send local_path null to clear it."""

    model_config = ConfigDict(extra="forbid")

    name: str | None = None
    url: str | None = None
    default_branch: str | None = None
    local_path: str | None = None
    note: str | None = None
    reads: list[str] | None = Field(default=None, description="Replaces the whole list")
    position: int | None = None


def _repo(r: dict[str, Any]) -> dict[str, Any]:
    keys = ("name", "url", "default_branch", "local_path", "note", "reads")
    return {k: r[k] for k in keys}


def register(server: MCPServer) -> None:
    @server.tool()
    async def get_project_context(ctx: Context, project: Project) -> dict[str, Any]:
        """The repos where a project's code lives and the files an agent reads first
        (CLAUDE.md, key docs). Call it before working on the project's code."""
        async with api(ctx) as client:
            c = await client.call("GET", f"/projects/{project}/context")
        return {
            "project": c["key"],
            "name": c["name"],
            "description": c["description_md"],
            "repos": [_repo(r) for r in c["repos"]],
            "how_to_use": HOW_TO_USE if c["repos"] else "No repos linked yet.",
        }

    @server.tool()
    async def add_repo(
        ctx: Context,
        project: Project,
        name: str,
        url: Annotated[str, Field(description="https://github.com/owner/repo, never with a token")],
        default_branch: str = "main",
        local_path: Annotated[
            str | None, Field(description="Absolute path on the owner's machine")
        ] = None,
        note: Annotated[str, Field(description="What lives in this repo")] = "",
        reads: Annotated[
            list[str] | None, Field(description="Files to read first, like CLAUDE.md")
        ] = None,
    ) -> dict[str, Any]:
        """Link a repo to a project (project admins). Only metadata, never credentials.
        Confirm with the user in the chat before calling it."""
        body = {
            "name": name,
            "url": url,
            "default_branch": default_branch,
            "local_path": local_path,
            "note": note,
            "reads": reads or [],
        }
        async with api(ctx) as client:
            repo = await client.call("POST", f"/projects/{project}/repos", json=body)
        return _repo(repo)

    @server.tool()
    async def update_repo(
        ctx: Context, project: Project, repo: Repo, changes: RepoChanges
    ) -> dict[str, Any]:
        """Change a linked repo (project admins). Only the fields you send change.
        Confirm with the user in the chat before calling it."""
        body = changes.model_dump(mode="json", exclude_unset=True)
        if not body:
            raise APIErrorMessage("Send at least one field in `changes`.")
        async with api(ctx) as client:
            out = await client.call(
                "PATCH", f"/projects/{project}/repos/{quote(repo, safe='')}", json=body
            )
        return _repo(out)

    @server.tool()
    async def remove_repo(ctx: Context, project: Project, repo: Repo) -> dict[str, Any]:
        """Unlink a repo from a project (project admins). The repo itself is untouched.
        Confirm with the user in the chat before calling it."""
        async with api(ctx) as client:
            await client.call("DELETE", f"/projects/{project}/repos/{quote(repo, safe='')}")
        return {"removed": repo, "project": project}
