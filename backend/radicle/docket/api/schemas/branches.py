from typing import Any

from pydantic import Field

from radicle.docket.api.schemas.github import GitHubTicketOut
from radicle.docket.api.schemas.tickets import StatusRef, UserRef
from radicle.docket.db.models import BranchStage, BranchState, GitHubItem, GitHubState
from radicle.docket.services import branches, github_api, github_sync
from radicle.docket.services.branch_tree import Group, Known, Part, RepoTree, Row
from radicle.platform.api.schemas import Input, Output, UtcDatetime


def _ticket(known: Known) -> GitHubTicketOut:
    t = known.ticket
    status = StatusRef(name=t.status.name, category=t.status.category)
    return GitHubTicketOut(key=known.key, title=t.title, status=status)


class BranchPullOut(Output):
    number: int
    title: str
    url: str
    state: GitHubState
    draft: bool

    @classmethod
    def build(cls, pull: GitHubItem) -> "BranchPullOut":
        return cls(
            number=pull.number,
            title=pull.title,
            url=pull.url,
            state=GitHubState(pull.state),
            draft=pull.draft,
        )


class BranchCommitOut(Output):
    sha: str
    message: str
    author: str
    at: UtcDatetime


class PullDraftOut(Output):
    title: str
    body: str


class BranchPartOut(Output):
    branch: str
    title: str = Field(description="What it delivers, in the words of who works on it")
    base: str = Field(description="The branch it comes from")
    state: BranchState
    stage: BranchStage | None = Field(description="null once it is merged")
    stage_chosen: bool = Field(description="Someone chose it; if not, Radicle works it out")
    active: bool = Field(description="It moved in the last two hours")
    on_github: bool
    url: str | None
    ahead: int | None = Field(description="Commits its base doesn't have")
    behind: int | None = Field(description="Commits of its base it doesn't have")
    added: int | None
    removed: int | None
    checks: str | None = Field(description="Its tests: passing, running or failing")
    review: str | None = Field(description="approved, changes or waiting")
    conflicts: bool
    changed_at: UtcDatetime | None
    commits: list[BranchCommitOut] = Field(description="The last ones, newest first")
    by: UserRef | None = Field(description="Who told how it goes")
    pull: BranchPullOut | None
    pull_draft: PullDraftOut | None = Field(
        description="What its pull request would say; null when it can't have one yet"
    )

    @classmethod
    def build(cls, p: Part, full_name: str | None) -> "BranchPartOut":
        row, on_github = p.row, bool(p.row and p.row.on_github)
        by = row.reported_by if row and not p.hidden else None
        text = None
        if row and on_github and p.pull is None and row.ahead:
            key, ticket = (p.known.key, p.known.ticket) if p.known else (None, None)
            text = branches.draft(key, ticket, row)
        return cls(
            branch=p.name,
            title=p.title,
            base=p.base,
            state=p.state,
            stage=p.stage,
            stage_chosen=bool(row and row.stage),
            active=p.active,
            on_github=on_github,
            url=f"https://{github_api.host()}/{full_name}/tree/{p.name}" if on_github else None,
            ahead=row.ahead if row else None,
            behind=row.behind if row else None,
            added=row.added if row else None,
            removed=row.removed if row else None,
            checks=row.checks if row and p.pull else None,
            review=row.review if row and p.pull else None,
            conflicts=bool(row and p.pull and row.conflicts),
            changed_at=row.changed_at if row else p.pull and p.pull.changed_at,
            commits=[BranchCommitOut(**c) for c in row.commits] if row else [],
            by=UserRef(handle=by.handle, display_name=by.display_name, kind=by.kind)
            if by
            else None,
            pull=BranchPullOut.build(p.pull) if p.pull else None,
            pull_draft=PullDraftOut(title=text.title, body=text.body) if text else None,
        )


class BranchRowOut(Output):
    ticket: GitHubTicketOut | None = Field(description="null for a branch that is for none")
    state: BranchState
    stage: BranchStage | None = Field(description="The one of its branch that is furthest behind")
    active: bool
    mine: bool = Field(description="Assigned to you, or you told how it goes")
    added: int
    removed: int
    parts: list[BranchPartOut]

    @classmethod
    def build(cls, r: Row, full_name: str | None) -> "BranchRowOut":
        rows = [p.row for p in r.parts if p.row]
        return cls(
            ticket=_ticket(r.known) if r.known else None,
            state=r.state,
            stage=r.stage,
            active=r.active,
            mine=r.mine,
            added=sum(x.added or 0 for x in rows),
            removed=sum(x.removed or 0 for x in rows),
            parts=[BranchPartOut.build(p, full_name) for p in r.parts],
        )


class BranchGroupOut(Output):
    base: str = Field(description="The branch the rows go into")
    trunk: bool = Field(description="It is the main branch of the repo")
    merged: bool = Field(description="All of it is in the main branch already")
    milestone: str | None
    wave: int | None
    pull: BranchPullOut | None = Field(description="The one that takes it to the main branch")
    ahead: int | None
    behind: int | None
    done: int = Field(description="Tickets that are in, of `total`")
    total: int = Field(description="Its rows, and the tickets of its wave without a branch")
    rows: list[BranchRowOut] = Field(description="One per ticket, what moves first")
    more: int = Field(description="Rows left out")
    waiting: list[GitHubTicketOut] = Field(description="Tickets of its wave without a branch yet")

    @classmethod
    def build(cls, g: Group, full_name: str | None) -> "BranchGroupOut":
        return cls(
            base=g.base,
            trunk=g.trunk,
            merged=g.merged,
            milestone=g.milestone,
            wave=g.wave,
            pull=BranchPullOut.build(g.pull) if g.pull else None,
            ahead=g.own.ahead if g.own else None,
            behind=g.own.behind if g.own else None,
            done=g.done,
            total=g.total,
            rows=[BranchRowOut.build(r, full_name) for r in g.rows],
            more=g.more,
            waiting=[_ticket(k) for k in g.waiting],
        )


class RepoBranchesOut(Output):
    repo: str = Field(description="Its name in the project's Context")
    full_name: str | None = Field(description="owner/repo when it is on GitHub")
    trunk: str = Field(description="Its main branch")
    connected: bool = Field(description="False: only what agents told shows")
    private: bool | None = Field(description="Whether it is private on GitHub, if connected")
    login: str | None = Field(description="Whose token connects it, on GitHub")
    synced_at: UtcDatetime | None
    problem: str | None
    groups: list[BranchGroupOut]
    older: int = Field(description="Branches nobody touched in 30 days, left out")

    @classmethod
    def build(cls, t: RepoTree) -> "RepoBranchesOut":
        c = t.connection
        return cls(
            repo=t.repo.name,
            full_name=t.full_name,
            trunk=t.trunk,
            connected=c is not None,
            private=c.private if c else None,
            login=c.login if c else None,
            synced_at=c.synced_at if c else None,
            problem=github_sync.PROBLEMS.get(c.problem) if c and c.problem else None,
            groups=[BranchGroupOut.build(g, t.full_name) for g in t.groups],
            older=t.older,
        )


class ProjectBranchesOut(Output):
    repos: list[RepoBranchesOut]
    blocks: list[dict[str, Any]] = Field(description="The same as blocks of the UI kit")


class BranchRef(Input):
    repo: str | None = Field(
        default=None, description="Its name in the Context; needed when there are several"
    )
    branch: str = Field(max_length=250)


class BranchLinkIn(BranchRef):
    """Fields left out stay as they are."""

    ticket: str | None = Field(default=None, description="Key of the ticket it is for; null: none")
    stage: BranchStage | None = Field(default=None, description="null: Radicle works it out")


class BranchPullIn(BranchRef):
    title: str | None = Field(default=None, description="Default: its ticket's title and key")
    body: str | None = Field(
        default=None, max_length=65_000, description="Markdown. Default: its commits"
    )
    base: str | None = Field(default=None, description="Default: the branch it comes from")
    draft: bool = False


class BranchReportIn(Input):
    branch: str = Field(max_length=250)
    title: str | None = Field(
        default=None, max_length=200, description="What it delivers, in a few words"
    )
    state: BranchState = Field(
        default=BranchState.working,
        description="working: someone is on it; ready: done and tested; merged: in its base",
    )
    base: str | None = Field(
        default=None, max_length=250, description="The branch it comes from; default: the main one"
    )
    added: int | None = Field(default=None, ge=0, le=10_000_000, description="Lines")
    removed: int | None = Field(default=None, ge=0, le=10_000_000, description="Lines")


class BranchReportsIn(Input):
    repo: str | None = Field(
        default=None, description="Its name in the Context; needed when there are several"
    )
    branches: list[BranchReportIn] = Field(min_length=1, max_length=branches.REPORT_MAX)
