"""GitHub in a project (RAD-198, ADR 0067). Members see; a project admin connects a
repo. The token goes in and never comes out."""

import uuid
from typing import Annotated, Any

from fastapi import APIRouter, Header, Query, Request, Response

from radicle.docket.api.schemas.github import (
    GitHubConnect,
    GitHubConnectionOut,
    GitHubItemOut,
    GitHubPatch,
    GitHubWebhookOut,
    ProjectGitHubOut,
)
from radicle.docket.db.models import GitHubKind, GitHubState
from radicle.docket.services import github
from radicle.docket.services.access import ProjectAccess, project_access
from radicle.platform.api.deps import CurrentPrincipal, Db, HumanUser
from radicle.platform.api.pagination import Limit
from radicle.platform.api.schemas import Page
from radicle.platform.errors import ValidationFailed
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


@router.post(f"{REPO}/webhook", response_model=GitHubWebhookOut, status_code=201)
async def new_github_webhook(key: str, name: str, user: HumanUser, db: Db) -> GitHubWebhookOut:
    """The URL and the secret to paste in the repo's webhooks on GitHub, so it tells Radicle at
    once. A new secret replaces the one before."""
    access = await _admin(db, user, key)
    connection = await github.connection_of(db, access.project, name)
    url, secret = await github.new_webhook_secret(db, connection)
    _audit(db, user, access, "project.github_webhook", repo=connection.full_name)
    return GitHubWebhookOut(url=url, secret=secret)


@router.get("/projects/{key}/github/items", response_model=Page[GitHubItemOut])
async def list_github_items(
    key: str,
    principal: CurrentPrincipal,
    db: Db,
    repo: str | None = None,
    kind: GitHubKind | None = None,
    state: GitHubState | None = None,
    linked: Annotated[bool | None, Query(description="With a ticket, or without one")] = None,
    q: Annotated[str, Query(max_length=200, description="In the title, or a number")] = "",
    limit: Limit = 50,
    cursor: str | None = None,
) -> Page[GitHubItemOut]:
    """The issues and pull requests of the connected repos, the last to change first."""
    access = await project_access(db, principal.user, key)
    if cursor and not cursor.isdecimal():
        raise ValidationFailed(
            "Invalid cursor. Use the next_cursor value from the previous page.",
            errors=[{"field": "cursor", "message": "invalid"}],
        )
    offset = int(cursor or 0)
    wanted = github.ItemFilter(repo=repo, kind=kind, state=state, linked=linked, text=q)
    found, more = await github.list_items(
        db, principal.user, access.project, wanted, limit=limit, offset=offset
    )
    return Page(
        items=[GitHubItemOut.build(v) for v in found],
        next_cursor=str(offset + limit) if more else None,
    )


@router.post("/hooks/github/{connection_id}", status_code=202)
async def github_webhook(
    connection_id: uuid.UUID,
    request: Request,
    db: Db,
    x_hub_signature_256: Annotated[str, Header()] = "",
) -> Response:
    """Where GitHub calls when something changes. No session: it checks GitHub's signature
    with the webhook's secret, and then reads the repo."""
    await github.receive_webhook(db, connection_id, x_hub_signature_256, await request.body())
    return Response(status_code=202)
