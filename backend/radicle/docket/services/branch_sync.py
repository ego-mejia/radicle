"""Reading the branches of a connected repo (RAD-171, ADR 0084): which branch each one comes
from, how far it is from it and how its pull request goes. It is part of every reading of the
repo, and asks only about what moved, a few branches at a time."""

import re
from dataclasses import dataclass
from datetime import datetime, timedelta
from typing import Any

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from radicle.docket.db.models import (
    GitHubConnection,
    GitHubItem,
    GitHubKind,
    GitHubLink,
    GitHubState,
    Project,
    RepoBranch,
    Ticket,
)
from radicle.docket.services.github_api import GitHub, GitHubProblem
from radicle.platform.db.models.base import utcnow

COMPARES = 40  # of one reading; the rest wait for the next one
PULLS = 15
COMMITS = 5  # the ones a branch shows
CHAIN = 250  # what GitHub gives at most
# An old branch is not compared again each time the main one moves.
RECENT = timedelta(days=30)
# Tests that failed may run again without a new commit.
RETRY = timedelta(days=1)

PASSED = {"success", "neutral", "skipped"}
RUNNING = {"pending", "queued", "in_progress", "waiting", "requested", "expected"}


@dataclass
class Reading:
    db: AsyncSession
    gh: GitHub
    project: Project
    connection: GitHubConnection
    trunk: str
    now: dict[str, str]  # the last commit of each branch
    rows: dict[str, RepoBranch]
    open: dict[str, GitHubItem]  # pull requests by their branch
    bases: set[str]  # branches that pull requests go into
    left: int  # comparisons to ask for in this reading

    async def compare(self, base: str, head: str) -> dict[str, Any] | None:
        """None when GitHub can't compare them: one is gone, or they have no common commit."""
        self.left -= 1
        try:
            return await self.gh.compare(base, head)
        except GitHubProblem as exc:
            if exc.code != "github_access":
                raise
            return None


def _chain(found: dict[str, Any]) -> list[str]:
    """The branch from its tip back, following what it was on and not what it merged."""
    commits = {c["sha"]: c for c in found["commits"]}
    chain: list[str] = []
    at = found["commits"][-1] if found["commits"] else None
    while at is not None and len(chain) < CHAIN:
        chain.append(at["sha"])
        parents = at["parents"]
        at = commits.get(parents[0]["sha"]) if parents else None
    return chain[::-1]


def _commit(raw: dict[str, Any]) -> dict[str, Any]:
    commit = raw["commit"]
    return {
        "sha": raw["sha"],
        "message": commit["message"].split("\n", 1)[0][:200],
        "author": (raw.get("author") or {}).get("login") or commit["author"]["name"],
        "at": commit["committer"]["date"],
    }


def _keep(row: RepoBranch, found: dict[str, Any] | None) -> None:
    """The figures of a branch against its base."""
    if found is None:
        row.ahead = row.behind = row.added = row.removed = None
        return
    had = bool(row.ahead)
    row.ahead, row.behind = found["ahead_by"], found["behind_by"]
    if not row.ahead:
        # Its commits are in its base now. The figures stay as they were.
        row.merged_at = row.merged_at or (utcnow() if had else None)
        return
    row.merged_at = None
    row.added = sum(f["additions"] for f in found.get("files", []))
    row.removed = sum(f["deletions"] for f in found.get("files", []))
    row.commits = [_commit(c) for c in reversed(found["commits"][-COMMITS:])]
    row.changed_at = datetime.fromisoformat(row.commits[0]["at"])


def parent(row: RepoBranch, reading: Reading) -> str:
    """The branch it comes from: the last one whose commits it has. One that others go into, or
    that it already came from, may have moved on since: it counts by the commits both have."""
    where = {sha: i for i, sha in enumerate(row.chain)}
    gathers = row.name in reading.bases
    best, last = reading.trunk, (-1, False)
    for other in reading.rows.values():
        tip, is_base = reading.now.get(other.name), other.name in reading.bases
        if other is row or tip is None or tip == row.sha:
            continue
        if gathers and not is_base:
            continue  # merged into it, not under it
        shared = where.get(tip, -1)
        exact = shared >= 0
        # Work goes on over a branch while its pull request waits.
        waits = other.name in reading.open and row.name not in reading.open
        if not gathers and (is_base or waits or other.name == row.base):
            shared = max([shared, *(where[sha] for sha in other.chain if sha in where)])
        if (found := (shared, exact or is_base)) > last and shared >= 0:
            best, last = other.name, found
    return best


def _names(key: str, *texts: str) -> int | None:
    """The first ticket of the project that the texts name."""
    pattern = rf"(?<![A-Za-z0-9]){re.escape(key)}-([1-9]\d{{0,8}})(?![0-9])"
    found = re.search(pattern, "\n".join(texts), re.IGNORECASE)
    return int(found[1]) if found else None


async def _link(reading: Reading, row: RepoBranch, messages: list[str]) -> None:
    """To the ticket its name, its commits or its pull request name, unless someone chose."""
    if row.linked_by_id is not None or row.ticket_id is not None:
        return
    db = reading.db
    if pull := reading.open.get(row.name):
        query = select(GitHubLink.ticket_id).where(GitHubLink.item_id == pull.id)
        row.ticket_id = await db.scalar(query.order_by(GitHubLink.created_at).limit(1))
    # What is merged into a branch names many tickets, and it is for none of them.
    texts = [row.name] if row.name in reading.bases else [row.name, *messages]
    number = _names(reading.project.key, *texts)
    if row.ticket_id is None and number is not None:
        row.ticket_id = await db.scalar(
            select(Ticket.id).where(
                Ticket.project_id == reading.project.id,
                Ticket.number == number,
                Ticket.deleted_at.is_(None),
            )
        )


def _stale(reading: Reading, row: RepoBranch) -> bool:
    """It moved, its base did, or its pull request goes into another one."""
    now, pull = reading.now, reading.open.get(row.name)
    if now[row.name] != row.sha or (pull and pull.base and pull.base != row.base):
        return True
    under = reading.rows.get(row.base or "")
    if pull is None and under is not None and under.merged_at is not None:
        return True  # what it was on is in the main branch now
    old = row.changed_at is not None and row.changed_at < utcnow() - RECENT
    if old or row.merged_at is not None:
        return False
    return now.get(row.base or reading.trunk) != row.base_sha


async def _figures(reading: Reading, row: RepoBranch, found: dict[str, Any] | None) -> None:
    """Against the branch it comes from; `found` is against the main one."""
    pull = reading.open.get(row.name)
    base = (pull.base if pull else None) or parent(row, reading)
    if base != reading.trunk and base in reading.now:
        found = await reading.compare(base, row.name)
    row.base, row.base_sha, row.pull_seen = base, reading.now.get(base), None
    _keep(row, found)
    commits = reversed(found["commits"]) if found else []
    await _link(reading, row, [c["commit"]["message"] for c in commits])


async def _branches(reading: Reading) -> None:
    waiting = [r for r in reading.rows.values() if r.on_github and _stale(reading, r)]
    # What people work on goes first, and then what was never read.
    waiting.sort(key=lambda r: (r.name not in reading.open, r.reported_at is None, r.ahead or 0))
    read: list[tuple[RepoBranch, dict[str, Any] | None]] = []
    for row in waiting:
        if reading.left <= 0:
            break
        found = await reading.compare(reading.trunk, row.name)
        row.sha, row.chain = reading.now[row.name], _chain(found) if found else []
        read.append((row, found))
    for row, found in read:
        await _figures(reading, row, found)


def _checks(states: set[str]) -> str | None:
    if not states:
        return None
    if states & RUNNING:
        return "running"
    return "passing" if states <= PASSED else "failing"


def _review(pull: dict[str, Any], reviews: list[dict[str, Any]]) -> str | None:
    """What the last word of each person says; a comment is not a word."""
    last = {r["user"]["login"]: r["state"] for r in reviews if r["user"]}
    said = {s for s in last.values() if s in ("APPROVED", "CHANGES_REQUESTED")}
    if "CHANGES_REQUESTED" in said:
        return "changes"
    if pull.get("requested_reviewers") or pull.get("requested_teams"):
        return "waiting"
    return "approved" if said else None


async def _pulls(reading: Reading) -> None:
    """How each open pull request goes: only the ones that moved or that can still change."""
    retry = utcnow() - RETRY

    def unsettled(row: RepoBranch, pull: GitHubItem) -> bool:
        failed = row.checks == "failing" and row.changed_at is not None and row.changed_at > retry
        return row.pull_seen != pull.changed_at or row.checks == "running" or failed

    pairs = [(r, p) for name, p in reading.open.items() if (r := reading.rows.get(name))]
    for row, pull in [x for x in pairs if unsettled(*x)][:PULLS]:
        raw = await reading.gh.pull(pull.number)
        state = raw.get("mergeable_state")
        row.conflicts = state == "dirty"
        # GitHub works it out after the first time it is asked.
        row.pull_seen = None if state == "unknown" else pull.changed_at
        row.added, row.removed = raw["additions"], raw["deletions"]
        row.review = _review(raw, await reading.gh.reviews(pull.number))
        row.checks = _checks(await reading.gh.checks(raw["head"]["sha"]))


async def _items(db: AsyncSession, connection: GitHubConnection) -> list[GitHubItem]:
    query = select(GitHubItem).where(
        GitHubItem.connection_id == connection.id, GitHubItem.kind == GitHubKind.pr
    )
    return list(await db.scalars(query.order_by(GitHubItem.number)))


def _gone(row: RepoBranch, merged: set[str | None]) -> bool:
    """Nobody said anything of it and nothing came out of it."""
    kept = row.linked_by_id or row.reported_at or row.merged_at or row.name in merged
    return not kept


async def read(
    db: AsyncSession,
    gh: GitHub,
    project: Project,
    connection: GitHubConnection,
    now: dict[str, str],
) -> None:
    """`now` has the last commit of each branch. The pull requests are already kept."""
    trunk = connection.repo.default_branch
    if trunk not in now:
        # The Context names one that is not there: GitHub knows.
        trunk = connection.repo.default_branch = (await gh.repo()).default_branch
    pulls = await _items(db, connection)
    here = select(RepoBranch).where(RepoBranch.repo_id == connection.repo_id)
    rows = {row.name: row for row in await db.scalars(here)}
    merged = {p.branch for p in pulls if p.state == GitHubState.merged}
    for name, row in list(rows.items()):
        if row.on_github and name not in now:
            row.on_github, row.chain = False, []
            if _gone(row, merged):
                await db.delete(row)
                del rows[name]
    for name in now:
        if name == trunk:
            continue
        if name not in rows:
            rows[name] = RepoBranch(repo_id=connection.repo_id, name=name, chain=[], commits=[])
            db.add(rows[name])
        rows[name].on_github = True
    reading = Reading(
        db=db,
        gh=gh,
        project=project,
        connection=connection,
        trunk=trunk,
        now=now,
        rows=rows,
        open={p.branch: p for p in pulls if p.state == GitHubState.open and p.branch},
        bases={p.base for p in pulls if p.base and p.base != trunk},
        left=COMPARES,
    )
    await _branches(reading)
    await _branches(reading)  # the ones whose base turned out to be merged
    await _pulls(reading)
    await db.flush()
