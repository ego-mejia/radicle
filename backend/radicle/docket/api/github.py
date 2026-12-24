"""GitHub in a project (RAD-198, ADR 0067). Members see; a project admin connects a
repo. The token goes in and never comes out."""

from typing import Any

from fastapi import APIRouter, Response

from radicle.docket.api.schemas.github import (
    GitHubConnect,
    GitHubConnectionOut,
    GitHubPatch,
    ProjectGitHubOut,
)
from radicle.docket.services import github
from radicle.docket.services.access import ProjectAccess, project_access
from radicle.platform.api.deps import CurrentPrincipal, Db, HumanUser
from radicle.platform.services import audit

router = APIRouter(tags=["github"])
REPO = "/projects/{key}/repos/{name}/github"


async def _admin(db: Db, user: Any, key: str) -> ProjectAccess:
    return await project_access(db, user, key, write=True, permission="project.settings")


def _audit(db: Db, user: Any, access: ProjectAccess, action: str, **extra: Any) -> None:
    key, pid = access.project.key, access.project.id
    audit.record(db, user, action, target_type="project", target_id=key, project_id=pid, **extra)


@router.get("/projects/{key}/github", response_model=ProjectGitHubOut)
async def get_project_github(key: str, principal: CurrentPrincipal, db: Db) -> ProjectGitHubOut:
    """The repos of the Context that live on GitHub, and which ones are connected."""
    access = await project_access(db, principal.user, key)
    return ProjectGitHubOut.build(await github.repos(db, access.project))


@router.put(REPO, response_model=GitHubConnectionOut)
async def connect_github(
    key: str, name: str, body: GitHubConnect, user: HumanUser, db: Db
) -> GitHubConnectionOut:
    """Checks the token with GitHub, keeps it encrypted and brings the issues and pull
    requests. On a connected repo it changes the token."""
    access = await _admin(db, user, key)
    connection = await github.connect(db, access.project, name, body.token, user)
    _audit(db, user, access, "project.github_connect", repo=connection.full_name)
    return GitHubConnectionOut.build(connection)


@router.patch(REPO, response_model=GitHubConnectionOut)
async def patch_github(
    key: str, name: str, body: GitHubPatch, user: HumanUser, db: Db
) -> GitHubConnectionOut:
    access = await _admin(db, user, key)
    connection = await github.connection_of(db, access.project, name)
    before = {"issues_to_inbox": connection.issues_to_inbox}
    connection.issues_to_inbox = body.issues_to_inbox
    after = body.model_dump()
    full_name = connection.full_name
    _audit(db, user, access, "project.github_update", repo=full_name, before=before, after=after)
    return GitHubConnectionOut.build(connection)


@router.delete(REPO, status_code=204)
async def disconnect_github(key: str, name: str, user: HumanUser, db: Db) -> Response:
    """Deletes the token and what Radicle kept of the repo. Nothing changes on GitHub."""
    access = await _admin(db, user, key)
    connection = await github.connection_of(db, access.project, name)
    _audit(db, user, access, "project.github_disconnect", repo=connection.full_name)
    await github.disconnect(db, connection)
    return Response(status_code=204)


@router.post(f"{REPO}/sync", response_model=GitHubConnectionOut)
async def sync_github(
    key: str, name: str, principal: CurrentPrincipal, db: Db
) -> GitHubConnectionOut:
    """Reads the repo now, without waiting for the next two minutes."""
    access = await project_access(db, principal.user, key, write=True, permission="ticket.edit")
    connection = await github.connection_of(db, access.project, name)
    await github.sync_now(db, connection)
    return GitHubConnectionOut.build(connection)
