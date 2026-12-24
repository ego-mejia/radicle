"""Reading a connected repo (RAD-198, ADR 0067): what changed in its issues, pull requests and
branches since the last time. Every two minutes, and at once when GitHub calls the webhook."""

import re
import uuid
from datetime import UTC, datetime
from typing import Any

from sqlalchemy import or_, select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.ext.asyncio import AsyncSession

from radicle.docket.db.models import (
    GitHubConnection,
    GitHubItem,
    GitHubKind,
    GitHubLink,
    GitHubState,
    Project,
    ProjectRepo,
    Ticket,
)
from radicle.docket.services import branch_sync, github_api, github_events, github_inbox
from radicle.platform import crypto
from radicle.platform.db.models.base import utcnow
from radicle.platform.services import queue

EVERY, ONE = "github_sync", "github_sync_one"
# For a repo without issues, whatever it gets later is new. Before GitHub existed, but not 1970:
# since=1970-01-01T00:00:00Z brings nothing.
START = datetime(2008, 1, 1, tzinfo=UTC)
# One reading tells at most these pushes; more is a repo being copied, not people working.
PUSHES = 50
OLD_PULLS = 50

TOKEN_PROBLEM, OTHER_REPO = "github_token", "github_other_repo"
PROBLEMS = {
    TOKEN_PROBLEM: "GitHub doesn't accept the token any more. Create another one and change it.",
    OTHER_REPO: "Its URL in the Context is another repo now. Connect it with a token for that one.",
    "github_access": "The token can't read this repo any more. Check what it opens on GitHub.",
    "github_moved": "The repo has another name on GitHub. Change its URL in the Context.",
    "github_limited": "GitHub is limiting how much it answers. Radicle tries again on its own.",
    "github_unavailable": "GitHub didn't answer. Radicle tries again on its own.",
    "github_no_issues": "The repo has its issues turned off on GitHub.",
    "github_failed": "GitHub answered with an error. Radicle tries again on its own.",
}


def _moment(value: str | None) -> datetime | None:
    return datetime.fromisoformat(value) if value else None


def _state(raw: dict[str, Any]) -> GitHubState:
    if raw["state"] == "open":
        return GitHubState.open
    merged = (raw.get("pull_request") or {}).get("merged_at")
    return GitHubState.merged if merged else GitHubState.closed


def named(project_key: str, *texts: str | None) -> set[int]:
    """The tickets a title or a branch names: "Pay by card (PA-7)", feat/pa-7-card."""
    pattern = rf"(?<![A-Za-z0-9]){re.escape(project_key)}-([1-9]\d{{0,8}})(?![0-9])"
    return {int(n) for text in texts for n in re.findall(pattern, text or "", re.IGNORECASE)}


async def link(db: AsyncSession, project: Project, item: GitHubItem, numbers: set[int]) -> bool:
    """Links it to those tickets of the project; whether it found any."""
    query = select(Ticket.id).where(
        Ticket.project_id == project.id, Ticket.number.in_(numbers), Ticket.deleted_at.is_(None)
    )
    ids = list(await db.scalars(query)) if numbers else []
    for ticket_id in ids:
        values = {"ticket_id": ticket_id, "item_id": item.id}
        await db.execute(insert(GitHubLink).values(values).on_conflict_do_nothing())
    return bool(ids)


def _head(pull: dict[str, Any]) -> str:
    """Its branch; with its owner when it is in a fork, where it can be called main too."""
    head = pull["head"]
    ours = pull["base"].get("repo") or {}
    theirs = head.get("repo", ours) or {}  # null when the fork was deleted
    name: str = head["ref"] if theirs.get("id") == ours.get("id") else head["label"]
    return name


async def save(
    db: AsyncSession,
    connection: GitHubConnection,
    raw: dict[str, Any],
    pull: dict[str, Any] | None = None,
    before: GitHubItem | None = None,
) -> GitHubItem:
    """Keep an issue or pull request as GitHub gives it."""
    item = before or GitHubItem(connection_id=connection.id, connection=connection)
    item.number = raw["number"]
    item.kind = GitHubKind.pr if "pull_request" in raw else GitHubKind.issue
    item.state, item.title, item.url = _state(raw), raw["title"], raw["html_url"]
    item.author = (raw.get("user") or {}).get("login") or "ghost"
    item.draft = bool(raw.get("draft"))
    if pull:
        item.branch, item.base = _head(pull), pull["base"]["ref"]
    item.opened_at = datetime.fromisoformat(raw["created_at"])
    item.changed_at = datetime.fromisoformat(raw["updated_at"])
    item.closed_at = _moment(raw.get("closed_at"))
    if before is None:
        db.add(item)
    await db.flush()
    return item


async def _pushes(
    db: AsyncSession, project: Project, connection: GitHubConnection, now: dict[str, str]
) -> None:
    before = connection.branches
    if before is not None:
        moved = [(name, sha) for name, sha in now.items() if before.get(name) != sha]
        for name, sha in moved[:PUSHES]:
            await github_events.pushed(db, project, connection, name, sha)
    connection.branches = now


async def _changed(
    db: AsyncSession, connection: GitHubConnection, found: list[dict[str, Any]]
) -> list[tuple[dict[str, Any], GitHubItem | None]]:
    """The ones that are not here as GitHub has them, each with what is kept of it."""
    query = select(GitHubItem).where(
        GitHubItem.connection_id == connection.id,
        GitHubItem.number.in_([raw["number"] for raw in found]),
    )
    here = {item.number: item for item in await db.scalars(query)}
    pairs = [(raw, here.get(raw["number"])) for raw in found]
    return [(r, i) for r, i in pairs if i is None or i.changed_at != _moment(r["updated_at"])]


async def _read(db: AsyncSession, project: Project, connection: GitHubConnection) -> None:
    last = connection.changed_to
    token = crypto.decrypt(connection.token_encrypted)
    async with github_api.github(token, connection.full_name) as gh:
        found = await (gh.open_issues() if last is None else gh.issues_since(last))
        changed = await _changed(db, connection, found)
        prs = [raw for raw, _ in changed if "pull_request" in raw]
        pulls = await gh.pulls() if prs else {}
        # One that is open for long is not among the last to change; its branch may name a ticket.
        old = [p["number"] for p in prs if p["state"] == "open" and p["number"] not in pulls]
        pulls |= {number: await gh.pull(number) for number in old[:OLD_PULLS]}
        branches = await gh.branches()

    for raw, before in changed:
        was = before and (before.state, named(project.key, before.title, before.branch))
        item = await save(db, connection, raw, pulls.get(raw["number"]), before)
        names = named(project.key, item.title, item.branch) - (was[1] if was else set())
        linked = await link(db, project, item, names)
        # An old one shows up when someone comments on it; that doesn't make it new.
        new = before is None and last is not None and item.opened_at >= last
        if new or (was and was[0] != item.state):
            await github_events.changed(db, project, connection, item, new=new)
        waiting = new and not linked and item.state == GitHubState.open
        if waiting and connection.issues_to_inbox and item.kind == GitHubKind.issue:
            await github_inbox.receive(db, project, connection, item, raw)
    await _pushes(db, project, connection, branches)
    async with github_api.github(token, connection.full_name) as gh:
        await branch_sync.read(db, gh, project, connection, branches)
    moments = [datetime.fromisoformat(raw["updated_at"]) for raw in found]
    connection.changed_to = max([last or START, *moments])


async def sync(db: AsyncSession, connection: GitHubConnection) -> None:
    """Read what changed. A failure stays in `problem` until a reading works."""
    project = await db.get(Project, connection.repo.project_id)
    if project is None:  # pragma: no cover - foreign key
        return
    try:
        name = github_api.full_name(connection.repo.url) or ""
        if name.lower() != connection.full_name.lower():
            raise github_api.GitHubProblem(PROBLEMS[OTHER_REPO], code=OTHER_REPO)
        await _read(db, project, connection)
        connection.problem, connection.synced_at = None, utcnow()
    except github_api.GitHubProblem as exc:
        connection.problem = exc.code
    await db.flush()


async def enqueue(db: AsyncSession, connection: GitHubConnection) -> None:
    lock = f"github-{connection.id}"
    await queue.enqueue(db, ONE, queueing_lock=lock, connection_id=str(connection.id))


@queue.handler(ONE)
async def sync_one(db: AsyncSession, connection_id: str) -> None:
    query = select(GitHubConnection).where(GitHubConnection.id == uuid.UUID(connection_id))
    locked = query.with_for_update(of=GitHubConnection, skip_locked=True)
    connection = await db.scalar(locked)
    if connection is not None:
        await sync(db, connection)


@queue.handler(EVERY)
async def sync_every(db: AsyncSession, **_: Any) -> None:
    """One job per repo, so a slow one doesn't hold the rest. A token GitHub refused is not
    tried again until someone changes it, and archived projects don't change."""
    query = (
        select(GitHubConnection)
        .join(ProjectRepo, ProjectRepo.id == GitHubConnection.repo_id)
        .join(Project, Project.id == ProjectRepo.project_id)
        .where(
            or_(GitHubConnection.problem.is_(None), GitHubConnection.problem != TOKEN_PROBLEM),
            Project.archived_at.is_(None),
        )
    )
    for connection in await db.scalars(query):
        await enqueue(db, connection)
