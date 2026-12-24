"""The branches of a project's repos (RAD-171, ADR 0084). Members see them."""

from typing import Literal

from fastapi import APIRouter

from radicle.docket.api.schemas.branches import ProjectBranchesOut, RepoBranchesOut
from radicle.docket.db.models import Project, User
from radicle.docket.services import branch_blocks, branch_tree
from radicle.docket.services.access import project_access
from radicle.platform.api.deps import CurrentPrincipal, Db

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


@router.get(BRANCHES, response_model=ProjectBranchesOut)
async def list_branches(
    key: str, principal: CurrentPrincipal, db: Db, repo: str | None = None, lang: Lang = "en"
) -> ProjectBranchesOut:
    """Which branches there are, which one each comes from and how far it is. What moves goes
    first; old branches are only counted."""
    access = await project_access(db, principal.user, key)
    return await _show(db, principal.user, access.project, repo, lang)
