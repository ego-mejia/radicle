"""The branches of a project's repos (RAD-171, ADR 0084). Members see them; whoever edits
tickets says what each one is for, tells how it goes and acts on GitHub with the token that
the project has connected."""

from typing import Annotated, Literal

from fastapi import APIRouter, Query, Response

from radicle.docket.api.schemas.branches import (
    BranchLinkIn,
    BranchPullIn,
    BranchRef,
    BranchReportsIn,
    ProjectBranchesOut,
    RepoBranchesOut,
)
from radicle.docket.db.models import Project, RepoBranch, User
from radicle.docket.services import branch_blocks, branch_tree, branches
from radicle.docket.services.access import ProjectAccess, project_access
from radicle.docket.services.tickets import load_ticket
from radicle.platform.api.deps import CurrentPrincipal, Db
from radicle.platform.errors import ValidationFailed
from radicle.platform.services import audit

router = APIRouter(tags=["branches"])
Lang = Literal["en", "es"]
BRANCHES = "/projects/{key}/branches"


async def _show(
    db: Db, user: User, project: Project, repo: str | None = None, lang: Lang = "en"
) -> ProjectBranchesOut:
    found = await branch_tree.trees(db, user, project, repo)
    return ProjectBranchesOut(
        repos=[RepoBranchesOut.build(t) for t in found], blocks=branch_blocks.blocks(found, lang)
    )


async def _editor(db: Db, user: User, key: str) -> ProjectAccess:
    return await project_access(db, user, key, write=True, permission="ticket.edit")


async def _find(db: Db, project: Project, repo: str | None, branch: str) -> RepoBranch:
    return await branches.find(db, await branches.pick_repo(db, project, repo), branch)


@router.get(BRANCHES, response_model=ProjectBranchesOut)
async def list_branches(
    key: str, principal: CurrentPrincipal, db: Db, repo: str | None = None, lang: Lang = "en"
) -> ProjectBranchesOut:
    """Which branches there are, which one each comes from and how far it is. What moves goes
    first; old branches are only counted."""
    access = await project_access(db, principal.user, key)
    return await _show(db, principal.user, access.project, repo, lang)


@router.patch(BRANCHES, response_model=ProjectBranchesOut)
async def link_branch(
    key: str, body: BranchLinkIn, principal: CurrentPrincipal, db: Db
) -> ProjectBranchesOut:
    """Says which ticket a branch is for, and its stage when Radicle gets it wrong."""
    user = principal.user
    access = await _editor(db, user, key)
    row = await _find(db, access.project, body.repo, body.branch)
    if "ticket" in body.model_fields_set:
        ticket = None
        if body.ticket:
            _, ticket = await load_ticket(
                db, user, body.ticket, write=True, permission="ticket.edit"
            )
            if ticket.project_id != access.project.id:
                raise ValidationFailed(
                    f"{body.ticket} is not a ticket of {access.project.key}.",
                    errors=[{"field": "ticket", "message": "of another project"}],
                )
        await branches.link(db, user, row, ticket)
    if "stage" in body.model_fields_set:
        row.stage = body.stage
        await db.flush()
    return await _show(db, user, access.project)


@router.delete(BRANCHES, status_code=204)
async def forget_branch(
    key: str,
    principal: CurrentPrincipal,
    db: Db,
    branch: Annotated[str, Query(max_length=250)],
    repo: str | None = None,
) -> Response:
    """Drops what was said of a branch: its ticket, its stage and how it goes. Nothing changes
    on GitHub, and one that is there still shows."""
    access = await _editor(db, principal.user, key)
    row = await _find(db, access.project, repo, branch)
    await branches.forget(db, row)
    return Response(status_code=204)


@router.post(f"{BRANCHES}/update", response_model=ProjectBranchesOut)
async def update_branch(
    key: str, body: BranchRef, principal: CurrentPrincipal, db: Db
) -> ProjectBranchesOut:
    """Brings the new commits of its base into a branch, on GitHub, with a merge."""
    access = await _editor(db, principal.user, key)
    row = await _find(db, access.project, body.repo, body.branch)
    await branches.update(db, access.project, row)
    audit.record(
        db,
        principal.user,
        "project.branch_update",
        target_type="project",
        target_id=access.project.key,
        project_id=access.project.id,
        repo=row.repo.name,
        branch=row.name,
    )
    return await _show(db, principal.user, access.project)


@router.post(f"{BRANCHES}/pull", response_model=ProjectBranchesOut, status_code=201)
async def open_branch_pull(
    key: str, body: BranchPullIn, principal: CurrentPrincipal, db: Db
) -> ProjectBranchesOut:
    """Opens the pull request of a branch on GitHub and links it to its ticket. On a public
    repo anyone reads it."""
    user = principal.user
    access = await _editor(db, user, key)
    row = await _find(db, access.project, body.repo, body.branch)
    ticket = await branch_tree.ticket_of(db, user, row)
    item = await branches.create_pull(
        db,
        access,
        row,
        ticket,
        title=body.title,
        body=body.body,
        base=body.base,
        as_draft=body.draft,
    )
    audit.record(
        db,
        user,
        "project.pull_open",
        target_type="project",
        target_id=access.project.key,
        project_id=access.project.id,
        url=item.url,
    )
    return await _show(db, user, access.project)


@router.put("/tickets/{key}/branches", response_model=ProjectBranchesOut)
async def report_branches(
    key: str, body: BranchReportsIn, principal: CurrentPrincipal, db: Db
) -> ProjectBranchesOut:
    """How the work of a ticket goes, one branch per deliverable, from before the first push.
    What you leave out stays as it was."""
    user = principal.user
    access, ticket = await load_ticket(db, user, key, write=True, permission="ticket.edit")
    repo = await branches.pick_repo(db, access.project, body.repo)
    told = [branches.Report(**b.model_dump()) for b in body.branches]
    await branches.report(db, user, ticket, repo, told)
    return await _show(db, user, access.project, repo.name)
