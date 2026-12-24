"""What happens on GitHub as public events (RAD-198, ADR 0067): webhooks, chat channels,
automation rules and, from RAD-197 on, the flows that start with them. Nobody gets a
notification for these."""

from typing import Any

from sqlalchemy.ext.asyncio import AsyncSession

from radicle.docket.db.models import (
    GitHubConnection,
    GitHubItem,
    GitHubKind,
    GitHubState,
    Project,
)
from radicle.platform.db.models import OutboxEvent
from radicle.platform.services import events
from radicle.platform.services.events import PublicEvent

APP, TYPE = "docket", "github"
PUSH, ISSUE_OPENED = "github.push", "github.issue_opened"
PR_OPENED, PR_CLOSED = "github.pr_opened", "github.pr_closed"
NAMES = {
    PUSH: "Someone pushes to a branch on GitHub",
    ISSUE_OPENED: "An issue is opened on GitHub",
    PR_OPENED: "A pull request is opened on GitHub",
    PR_CLOSED: "A pull request is merged or closed on GitHub",
}


def register() -> None:
    for name, label in NAMES.items():
        events.public_event(name, label)


async def _emit(db: AsyncSession, project: Project, name: str, data: dict[str, Any]) -> None:
    payload = {"event": name, "project": project.key, "data": data}
    await events.emit(db, APP, TYPE, actor=None, payload=payload)


async def pushed(
    db: AsyncSession, project: Project, connection: GitHubConnection, branch: str, sha: str
) -> None:
    data = {"repo": connection.full_name, "branch": branch, "sha": sha}
    await _emit(db, project, PUSH, data)


async def changed(
    db: AsyncSession,
    project: Project,
    connection: GitHubConnection,
    item: GitHubItem,
    *,
    new: bool,
) -> None:
    """A new one, or one that opened or closed again. One that came and went between two
    readings tells both."""
    data = {
        "repo": connection.full_name,
        "number": item.number,
        "title": item.title,
        "url": item.url,
        "author": item.author,
    }
    is_open = item.state == GitHubState.open
    if item.kind == GitHubKind.issue:
        if new:
            await _emit(db, project, ISSUE_OPENED, data)
        return
    data |= {"branch": item.branch, "base": item.base}
    if new or is_open:
        await _emit(db, project, PR_OPENED, data)
    if not is_open:
        await _emit(db, project, PR_CLOSED, data | {"merged": item.state == GitHubState.merged})


def _summary(name: str, data: dict[str, Any]) -> str:
    if name == PUSH:
        return f"{data['repo']}: new commits in {data['branch']}"
    what = {
        ISSUE_OPENED: "issue opened",
        PR_OPENED: "pull request opened",
        PR_CLOSED: "pull request merged" if data.get("merged") else "pull request closed",
    }[name]
    return f"{data['repo']} #{data['number']}, {what}: {data['title']}"


@events.publisher(APP, TYPE)
async def _publish(_: AsyncSession, event: OutboxEvent) -> list[PublicEvent]:
    name, data = event.payload["event"], event.payload["data"]
    scope = {"app": APP, "project": event.payload["project"]}
    return [PublicEvent(name, data, scope, _summary(name, data), data.get("url"))]
