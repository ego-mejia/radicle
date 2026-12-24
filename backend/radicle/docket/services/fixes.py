"""What broke in a project and how it was fixed (RAD-191, ADR 0070): its bugs and the tickets
that repaired something, each with what says why it happened. Reading them side by side is how
someone sees what keeps breaking; Radicle does not guess the cause."""

import re
import uuid
from collections import defaultdict
from collections.abc import Iterable
from dataclasses import dataclass, field
from datetime import datetime
from itertools import pairwise

from sqlalchemy import exists, func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from radicle.docket.db.models import (
    Area,
    Comment,
    GitHubItem,
    GitHubKind,
    GitHubLink,
    Resolution,
    Status,
    StatusCategory,
    Ticket,
    TicketStatusPeriod,
    TicketType,
    User,
)
from radicle.docket.services import search
from radicle.docket.services.access import project_access

# How teams mark a ticket that repairs something, besides the bug type.
TAGS = ("fix", "bugfix", "hotfix", "bug", "regression")
AREAS = ("fix", "fixes", "bugs", "arreglos", "errores")
TITLE = r"^(fix|arregl|corrig|corregir)"
PULL_REQUEST = r"^fix(\(|:|!|/)"  # Conventional Commits, or a fix/ branch
ABOUT_MAX = 700
COMMENT_MAX = 500
COMMENTS = 3
IMAGE = re.compile(r"!\[[^\]]*\]\([^)]*\)")


@dataclass(frozen=True)
class PullRequest:
    title: str
    url: str
    branch: str | None


@dataclass
class Fix:
    key: str
    type: str
    title: str
    status: str
    closed: bool
    area: str | None
    tags: list[str]
    at: datetime  # when it was closed, or reported if it is still open
    reopened: int  # times it went back from done: the first fix was not enough
    about: str
    comments: list[str] = field(default_factory=list)  # the last ones, oldest first
    pull_requests: list[PullRequest] = field(default_factory=list)


@dataclass(frozen=True)
class Fixes:
    items: list[Fix]
    total: int


def short(text: str, most: int) -> str:
    """The text without its pictures, cut at a word."""
    text = re.sub(r"\n{3,}", "\n\n", IMAGE.sub("", text)).strip()
    return text if len(text) <= most else f"{text[:most].rsplit(None, 1)[0]}…"


async def listing(
    db: AsyncSession,
    user: User,
    project: str,
    *,
    since: datetime | None = None,
    limit: int = 30,
    offset: int = 0,
) -> Fixes:
    """Newest first. Tickets with a security level stay out, also for who can see them: what
    is written from here ends in a page more people read."""
    access = await project_access(db, user, project)
    at = func.coalesce(Ticket.resolved_at, Ticket.created_at)
    repaired = exists().where(
        GitHubLink.ticket_id == Ticket.id,
        GitHubLink.item_id == GitHubItem.id,
        GitHubItem.kind == GitHubKind.pr.value,
        or_(GitHubItem.title.op("~*")(PULL_REQUEST), GitHubItem.branch.op("~*")(PULL_REQUEST)),
    )
    query = (
        search.base_query(user)
        .outerjoin(Area, Area.id == Ticket.area_id)
        .where(
            Ticket.project_id == access.project.id,
            Ticket.security_level_id.is_(None),
            Ticket.type != TicketType.draft,
            or_(Ticket.resolution.is_(None), Ticket.resolution == Resolution.done),
            or_(
                Ticket.type == TicketType.bug,
                Ticket.tags.overlap(list(TAGS)),
                Ticket.title.op("~*")(TITLE),
                func.lower(Area.name).in_(AREAS),
                repaired,
            ),
        )
    )
    if since is not None:
        query = query.where(at >= since)
    total = await db.scalar(query.with_only_columns(func.count()).order_by(None))
    rows = await db.execute(
        query.add_columns(Status, Area.name, at)
        .order_by(at.desc(), Ticket.id)
        .limit(limit)
        .offset(offset)
    )
    found: dict[uuid.UUID, Fix] = {}
    for ticket, status, area, when in rows.all():
        found[ticket.id] = Fix(
            key=f"{access.project.key}-{ticket.number}",
            type=ticket.type.value,
            title=ticket.title,
            status=status.name,
            closed=status.category is StatusCategory.done,
            area=area,
            tags=list(ticket.tags),
            at=when,
            reopened=0,
            about=short(ticket.description_md, ABOUT_MAX),
        )
    await _said(db, found)
    await _pull_requests(db, found)
    for ticket_id, times in (await reopenings(db, found)).items():
        found[ticket_id].reopened = times
    return Fixes(list(found.values()), total or 0)


async def _said(db: AsyncSession, found: dict[uuid.UUID, Fix]) -> None:
    place = (
        func.row_number()
        .over(partition_by=Comment.ticket_id, order_by=Comment.created_at.desc())
        .label("place")
    )
    last = (
        select(Comment.ticket_id, Comment.body_md, Comment.created_at, place)
        .where(Comment.ticket_id.in_(found), Comment.deleted_at.is_(None))
        .subquery()
    )
    rows = await db.execute(
        select(last.c.ticket_id, last.c.body_md)
        .where(last.c.place <= COMMENTS)
        .order_by(last.c.created_at)
    )
    for ticket_id, body in rows.all():
        if text := short(body, COMMENT_MAX):
            found[ticket_id].comments.append(text)


async def _pull_requests(db: AsyncSession, found: dict[uuid.UUID, Fix]) -> None:
    rows = await db.execute(
        select(GitHubLink.ticket_id, GitHubItem.title, GitHubItem.url, GitHubItem.branch)
        .join(GitHubItem, GitHubItem.id == GitHubLink.item_id)
        .where(
            GitHubLink.ticket_id.in_(found),
            GitHubItem.kind == GitHubKind.pr.value,
        )
        .order_by(GitHubItem.opened_at)
    )
    for ticket_id, title, url, branch in rows.all():
        found[ticket_id].pull_requests.append(PullRequest(title, url, branch))


async def reopenings(db: AsyncSession, ids: Iterable[uuid.UUID]) -> dict[uuid.UUID, int]:
    """Every period in done that ended with work again, not with another done status."""
    periods: dict[uuid.UUID, list[StatusCategory]] = defaultdict(list)
    rows = await db.execute(
        select(TicketStatusPeriod.ticket_id, TicketStatusPeriod.category)
        .where(TicketStatusPeriod.ticket_id.in_(ids))
        .order_by(TicketStatusPeriod.entered_at, TicketStatusPeriod.id)
    )
    for ticket_id, category in rows.all():
        periods[ticket_id].append(category)
    return {
        ticket_id: sum(
            was is StatusCategory.done and then is not StatusCategory.done
            for was, then in pairwise(seen)
        )
        for ticket_id, seen in periods.items()
    }
