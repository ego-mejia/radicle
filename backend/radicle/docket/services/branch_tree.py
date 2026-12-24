"""The branches of a project's repos as people follow them (RAD-171, ADR 0084): from the main
branch come the ones that gather work, like a wave's, and from each of those one row per
ticket with its deliverables. Only the tickets the reader can see show."""

import uuid
from collections import Counter, defaultdict
from collections.abc import Sequence
from dataclasses import dataclass, field
from datetime import UTC, datetime, timedelta

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from radicle.docket.db.models import (
    BranchStage,
    BranchState,
    GitHubConnection,
    GitHubItem,
    GitHubKind,
    GitHubLink,
    GitHubState,
    Milestone,
    Project,
    ProjectRepo,
    RepoBranch,
    Ticket,
    User,
)
from radicle.docket.services import github, github_api, search
from radicle.docket.services.branch_stage import STAGES, is_active, stage_of, state_of
from radicle.docket.services.milestone_waves import is_done, milestone_waves
from radicle.docket.services.project_context import get_repo, list_repos
from radicle.platform.db.models.base import utcnow

# How long what is finished, or left alone, stays in sight.
FINISHED, LEFT_ALONE = timedelta(days=14), timedelta(days=30)
MAX_ROWS = 60
MAX_FINISHED = 3
LONG_AGO = datetime.min.replace(tzinfo=UTC)


@dataclass(frozen=True)
class Known:
    key: str
    ticket: Ticket


@dataclass
class Part:
    """One deliverable: a branch, its pull request, or both."""

    name: str
    base: str
    state: BranchState
    stage: BranchStage | None
    active: bool
    row: RepoBranch | None
    pull: GitHubItem | None
    known: Known | None
    hidden: bool  # it is for a ticket the reader can't see

    @property
    def title(self) -> str:
        row = None if self.hidden else self.row
        if row and row.title:
            return row.title
        if self.pull:
            return self.pull.title
        # With only one commit, that is what it delivers.
        return str(row.commits[0]["message"]) if row and row.ahead == 1 else self.name

    @property
    def moved(self) -> datetime:
        row, pull = self.row, self.pull
        if self.state is BranchState.merged:
            when = (pull.closed_at if pull else None) or (row.merged_at if row else None)
            return when or (row.reported_at if row else None) or LONG_AGO
        found = [row.changed_at, row.reported_at] if row else []
        return max((m for m in (*found, pull and pull.changed_at) if m), default=LONG_AGO)


@dataclass
class Row:
    known: Known | None
    parts: list[Part]
    mine: bool = False

    @property
    def state(self) -> BranchState:
        states = {p.state for p in self.parts}
        order = (BranchState.working, BranchState.ready, BranchState.merged)
        return next(s for s in order if s in states)

    @property
    def stage(self) -> BranchStage | None:
        """The one of its part that is furthest behind."""
        return min((p.stage for p in self.parts if p.stage), key=STAGES.index, default=None)

    @property
    def active(self) -> bool:
        return any(p.active for p in self.parts)

    @property
    def moved(self) -> datetime:
        return max(p.moved for p in self.parts)


@dataclass
class Group:
    base: str
    trunk: bool
    rows: list[Row]
    own: RepoBranch | None = None
    pull: GitHubItem | None = None  # the one that takes it to the main branch
    merged: bool = False
    milestone: str | None = None
    wave: int | None = None
    waiting: list[Known] = field(default_factory=list)  # of its wave, without a branch yet
    done: int = 0
    total: int = 0
    more: int = 0


@dataclass
class RepoTree:
    repo: ProjectRepo
    full_name: str | None
    connection: GitHubConnection | None
    trunk: str
    groups: list[Group]
    older: int  # branches nobody has touched for long


@dataclass
class _Repo:
    trunk: str
    rows: dict[str, RepoBranch]
    pulls: list[GitHubItem]
    tickets: dict[uuid.UUID, Known]  # by id, only the visible ones
    links: dict[uuid.UUID, list[uuid.UUID]]  # of a pull request, its tickets

    def ticket_ids(self, row: RepoBranch | None, pull: GitHubItem | None) -> list[uuid.UUID]:
        own = [row.ticket_id] if row and row.ticket_id else []
        if row and row.linked_by_id:
            return own
        return own + (self.links[pull.id] if pull else [])

    def part(self, name: str, row: RepoBranch | None, pull: GitHubItem | None) -> Part:
        ids = self.ticket_ids(row, pull)
        known = next((self.tickets[i] for i in ids if i in self.tickets), None)
        state = state_of(row, pull)
        return Part(
            name=name,
            base=(pull.base if pull else None) or (row.base if row else None) or self.trunk,
            state=state,
            stage=stage_of(row, pull, known.ticket if known else None),
            active=is_active(row, state),
            row=row,
            pull=pull,
            known=known,
            hidden=bool(ids) and known is None,
        )


def _is_gone(row: RepoBranch) -> bool:
    return not row.on_github and row.sha is not None


def _parts(repo: _Repo) -> tuple[list[Part], int]:
    """Every branch and pull request worth a look, and how many were left alone for long."""
    found: list[Part] = []
    last: dict[str, GitHubItem] = {}
    for pull in repo.pulls:
        name = pull.branch or f"#{pull.number}"
        if name in last:  # an earlier one of the same branch
            found.append(repo.part(name, None, last[name]))
        last[name] = pull
    found += [repo.part(name, repo.rows.get(name), pull) for name, pull in last.items()]
    older, since = 0, utcnow() - LEFT_ALONE
    for name, row in repo.rows.items():
        if name in last:
            continue
        part = repo.part(name, row, None)
        said = row.reported_at is not None or row.linked_by_id is not None
        if part.hidden and not row.on_github:
            continue  # only its reader's own words would tell it exists
        if part.state is not BranchState.merged:
            if _is_gone(row) or not (row.ahead or said):
                continue
            if part.moved < since and not said:
                older += 1
                continue
        found.append(part)
    return found, older


def _gathers(repo: _Repo, parts: Sequence[Part]) -> set[str]:
    """The branches that others go into, like a wave's: for no ticket of their own, and with
    something merged, with several tickets or still without commits."""
    under: dict[str, list[Part]] = defaultdict(list)
    for part in parts:
        under[part.base].append(part)
    own = {p.name for p in parts if p.known or p.hidden}
    found: set[str] = set()
    for base in under.keys() - own - {repo.trunk}:
        row = repo.rows.get(base)
        tickets = {p.known.key for p in under[base] if p.known}
        merged = any(p.state is BranchState.merged for p in under[base])
        if merged or len(tickets) > 1 or row is None or not row.ahead:
            found.add(base)
    return found


def _group_of(part: Part, repo: _Repo, gathers: set[str]) -> str:
    at, seen = part.base, {part.name}
    while at not in gathers and at not in seen and at in repo.rows:
        seen.add(at)
        at = repo.rows[at].base or repo.trunk
    return at if at in gathers else repo.trunk


def _rows(parts: list[Part], user: User) -> list[Row]:
    """One per ticket; what is for none has its own."""
    rows: dict[str, Row] = {}
    for part in parts:
        key = part.known.key if part.known else f"{part.name}\n{part.pull and part.pull.number}"
        row = rows.setdefault(key, Row(part.known, []))
        row.parts.append(part)
        ticket = part.known.ticket if part.known else None
        by = part.row.reported_by_id if part.row else None
        row.mine |= user.id in (by, ticket.assignee_id if ticket else None)
    for row in rows.values():
        # A stack reads from its first branch to its last.
        order = {p.name: i for i, p in enumerate(row.parts)}
        row.parts.sort(key=lambda p: (_depth(p, row.parts), order[p.name]))
    # What still moves goes first.
    found = sorted(rows.values(), key=lambda r: r.moved, reverse=True)
    return sorted(found, key=lambda r: (r.state is BranchState.merged, not r.active))


def _depth(part: Part, parts: list[Part]) -> int:
    names = {p.name: p.base for p in parts}
    depth, at = 0, part.base
    while at in names and depth < len(names):
        depth, at = depth + 1, names[at]
    return depth


class _Progress:
    """How much of the wave a branch gathers is in. The waves of a milestone are read once."""

    def __init__(self, db: AsyncSession, user: User, project: Project) -> None:
        self.db, self.user, self.project = db, user, project
        self.waves: dict[uuid.UUID, dict[int, list[Known]]] = {}

    async def _of(self, milestone: Milestone) -> dict[int, list[Known]]:
        if milestone.id not in self.waves:
            found = await milestone_waves(self.db, self.user, self.project, milestone)
            self.waves[milestone.id] = {
                w.number: [Known(t.key, t.ticket) for t in w.tickets] for w in found.waves
            }
        return self.waves[milestone.id]

    async def fill(self, group: Group) -> None:
        here = {r.known.key: r for r in group.rows if r.known}
        plan: list[Known] = []
        milestones = Counter(
            r.known.ticket.milestone_id
            for r in here.values()
            if r.known and r.known.ticket.milestone_id
        )
        if milestones and not group.trunk:
            milestone = await self.db.get(Milestone, milestones.most_common(1)[0][0])
            if milestone is not None and milestone.project_id == self.project.id:
                waves = await self._of(milestone)
                count = Counter(n for n, ts in waves.items() for t in ts if t.key in here)
                if count:
                    group.milestone, group.wave = milestone.name, count.most_common(1)[0][0]
                    plan = waves[group.wave]
        without = [t for t in plan if t.key not in here]
        group.waiting = [t for t in without if not is_done(t.ticket)]
        group.total = len(group.rows) + len(without)
        merged = sum(r.state is BranchState.merged for r in group.rows)
        group.done = merged + len(without) - len(group.waiting)


async def _groups(progress: _Progress, repo: _Repo, parts: list[Part], user: User) -> list[Group]:
    gathers = _gathers(repo, parts)
    since = utcnow() - FINISHED
    by_name: dict[str, list[Part]] = defaultdict(list)
    own: dict[str, Part] = {}
    for part in parts:
        if part.name in gathers:
            own[part.name] = part
        else:
            by_name[_group_of(part, repo, gathers)].append(part)
    groups: list[Group] = []
    for name in [repo.trunk, *sorted(gathers)]:
        mine, trunk = own.get(name), name == repo.trunk
        row = repo.rows.get(name)
        alive = trunk or (row is not None and (row.on_github or row.sha is None))
        merged = not alive or (mine is not None and mine.state is BranchState.merged)
        rows = _rows(by_name[name], user)
        if trunk:
            old = (BranchState.merged,)
            rows = [r for r in rows if r.state not in old or r.moved > since]
        if not rows or (merged and max(r.moved for r in rows) < since):
            continue
        group = Group(name, trunk, rows, own=row, pull=mine.pull if mine else None, merged=merged)
        await progress.fill(group)
        group.more = max(0, len(rows) - MAX_ROWS)
        group.rows = rows[:MAX_ROWS]
        groups.append(group)
    # The wave people are in first, the main branch next and what is finished at the end.
    groups.sort(key=lambda g: max(r.moved for r in g.rows), reverse=True)
    groups.sort(key=lambda g: (g.merged, g.trunk))
    finished = [g for g in groups if g.merged][MAX_FINISHED:]
    return [g for g in groups if g not in finished]


async def _read(
    db: AsyncSession, user: User, repo: ProjectRepo, connection: GitHubConnection | None
) -> _Repo:
    here = select(RepoBranch).where(RepoBranch.repo_id == repo.id).order_by(RepoBranch.created_at)
    rows = {r.name: r for r in await db.scalars(here)}
    pulls: list[GitHubItem] = []
    if connection is not None:
        query = select(GitHubItem).where(
            GitHubItem.connection_id == connection.id,
            GitHubItem.kind == GitHubKind.pr,
            GitHubItem.state != GitHubState.closed,
        )
        pulls = list(await db.scalars(query.order_by(GitHubItem.number)))
    links: dict[uuid.UUID, list[uuid.UUID]] = defaultdict(list)
    linked = select(GitHubLink).where(GitHubLink.item_id.in_([p.id for p in pulls]))
    for link in await db.scalars(linked.order_by(GitHubLink.created_at, GitHubLink.ticket_id)):
        links[link.item_id].append(link.ticket_id)
    ids = {r.ticket_id for r in rows.values() if r.ticket_id}.union(*links.values())
    seen = search.base_query(user).add_columns(Project.key).where(Ticket.id.in_(ids))
    tickets = {t.id: Known(f"{key}-{t.number}", t) for t, key in (await db.execute(seen)).unique()}
    return _Repo(repo.default_branch, rows, pulls, tickets, links)


async def ticket_of(db: AsyncSession, user: User, row: RepoBranch) -> Ticket | None:
    """The one a branch is for, when this person can see it."""
    found: Ticket | None = await db.scalar(
        search.base_query(user).where(Ticket.id == row.ticket_id)
    )
    return found


async def trees(
    db: AsyncSession, user: User, project: Project, only: str | None = None
) -> list[RepoTree]:
    """The repos of the Context, each with its branches."""
    repos = [await get_repo(db, project, only)] if only else await list_repos(db, project)
    here = {c.repo_id: c for c in await github.connections(db, project)}
    progress = _Progress(db, user, project)
    found: list[RepoTree] = []
    for repo in repos:
        connection = here.get(repo.id)
        read = await _read(db, user, repo, connection)
        parts, older = _parts(read)
        found.append(
            RepoTree(
                repo=repo,
                full_name=connection.full_name if connection else github_api.full_name(repo.url),
                connection=connection,
                trunk=read.trunk,
                groups=await _groups(progress, read, parts, user),
                older=older,
            )
        )
    return found
