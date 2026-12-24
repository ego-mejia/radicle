"""How far a branch is (RAD-171, ADR 0084): from its pull request, from what the one who works
on it said and from its ticket, in that order. What a person chose wins."""

from datetime import timedelta

from radicle.docket.db.models import (
    BranchStage,
    BranchState,
    GitHubItem,
    GitHubState,
    RepoBranch,
    StatusCategory,
    Ticket,
)
from radicle.platform.db.models.base import utcnow

STAGES = list(BranchStage)
# Someone is on it if it moved this recently.
ACTIVE = timedelta(hours=2)


def state_of(row: RepoBranch | None, pull: GitHubItem | None) -> BranchState:
    if pull is not None and pull.state == GitHubState.merged:
        return BranchState.merged
    if pull is None and row is not None and (row.merged_at or row.state == BranchState.merged):
        return BranchState.merged
    said = row.state if row else None
    if pull is not None and not pull.draft and said != BranchState.working:
        return BranchState.ready
    return BranchState.ready if said == BranchState.ready else BranchState.working


def is_active(row: RepoBranch | None, state: BranchState) -> bool:
    if row is None or state is not BranchState.working:
        return False
    last = max((m for m in (row.changed_at, row.reported_at) if m), default=None)
    return last is not None and last > utcnow() - ACTIVE


def _of_pull(row: RepoBranch, pull: GitHubItem, done: bool) -> BranchStage:
    if pull.draft or row.conflicts or row.review == "changes":
        return BranchStage.dev
    if row.checks in ("running", "failing"):
        return BranchStage.tests
    if row.review == "approved" or done:
        return BranchStage.ready
    # Its tests pass and nobody has to look at it.
    ready = row.checks == "passing" and row.review is None
    return BranchStage.ready if ready else BranchStage.review


def stage_of(
    row: RepoBranch | None, pull: GitHubItem | None, ticket: Ticket | None
) -> BranchStage | None:
    """None once it is merged."""
    state = state_of(row, pull)
    if state is BranchState.merged:
        return None
    if row is None:  # in a fork, or gone
        return BranchStage.dev if pull and pull.draft else BranchStage.review
    if row.stage:
        return BranchStage(row.stage)
    category = ticket.status.category if ticket else None
    if pull is not None:
        return _of_pull(row, pull, category is StatusCategory.done)
    if state is BranchState.ready or category is StatusCategory.done:
        return BranchStage.ready
    if category is StatusCategory.todo and row.state is None:
        return BranchStage.plan
    return BranchStage.dev if row.ahead or row.state else BranchStage.plan
