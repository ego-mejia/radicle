"""A project's Context: the repos linked to it. Members read it; project admins change it."""

from typing import Any

from fastapi import APIRouter, Response

from radicle.docket.api import serializers as out
from radicle.docket.api.schemas.projects import ProjectContextOut, RepoCreate, RepoOut, RepoPatch
from radicle.docket.services import project_context as ctx
from radicle.docket.services.access import ProjectAccess, project_access
from radicle.platform.api.deps import CurrentPrincipal, Db
from radicle.platform.api.schemas import Page
from radicle.platform.services import audit

router = APIRouter(prefix="/projects/{key}", tags=["project context"])


async def _admin(db: Db, principal: CurrentPrincipal, key: str) -> ProjectAccess:
    return await project_access(db, principal.user, key, write=True, permission="project.settings")


def _audit(
    db: Db, principal: CurrentPrincipal, access: ProjectAccess, action: str, **change: Any
) -> None:
    """Each change to the Context is audited, with the repo before and after it."""
    project = access.project
    audit.record(
        db,
        principal.user,
        action,
        target_type="project",
        target_id=project.key,
        project_id=project.id,
        **change,
    )


@router.get("/context", response_model=ProjectContextOut)
async def get_context(key: str, principal: CurrentPrincipal, db: Db) -> ProjectContextOut:
    """The project's description and its linked repos, with the files to read first."""
    project = (await project_access(db, principal.user, key)).project
    return ProjectContextOut(
        key=project.key,
        name=project.name,
        description_md=project.description_md,
        repos=[out.repo_out(r) for r in await ctx.list_repos(db, project)],
    )


@router.get("/repos", response_model=Page[RepoOut])
async def list_repos(key: str, principal: CurrentPrincipal, db: Db) -> Page[RepoOut]:
    access = await project_access(db, principal.user, key)
    return Page(items=[out.repo_out(r) for r in await ctx.list_repos(db, access.project)])


@router.post("/repos", response_model=RepoOut, status_code=201)
async def add_repo(key: str, body: RepoCreate, principal: CurrentPrincipal, db: Db) -> RepoOut:
    access = await _admin(db, principal, key)
    spec = ctx.NewRepo(**body.model_dump(exclude={"reads"}), reads=tuple(body.reads))
    repo = await ctx.create_repo(db, access.project, spec)
    _audit(db, principal, access, "project.repo_add", after=ctx.snapshot(repo))
    return out.repo_out(repo)


@router.patch("/repos/{name}", response_model=RepoOut)
async def patch_repo(
    key: str, name: str, body: RepoPatch, principal: CurrentPrincipal, db: Db
) -> RepoOut:
    """Only the fields you send change; `local_path: null` clears it."""
    access = await _admin(db, principal, key)
    repo = await ctx.get_repo(db, access.project, name)
    before = ctx.snapshot(repo)
    changes = ctx.RepoChanges(
        **body.model_dump(exclude={"reads"}),
        reads=None if body.reads is None else tuple(body.reads),
        clear_local_path="local_path" in body.model_fields_set and body.local_path is None,
    )
    repo = await ctx.update_repo(db, access.project, repo, changes)
    _audit(db, principal, access, "project.repo_update", before=before, after=ctx.snapshot(repo))
    return out.repo_out(repo)


@router.delete("/repos/{name}", status_code=204)
async def remove_repo(key: str, name: str, principal: CurrentPrincipal, db: Db) -> Response:
    """Unlinks the repo from the project. The repo itself is not touched."""
    access = await _admin(db, principal, key)
    repo = await ctx.get_repo(db, access.project, name)
    before = ctx.snapshot(repo)
    await ctx.remove_repo(db, repo)
    _audit(db, principal, access, "project.repo_remove", before=before)
    return Response(status_code=204)
