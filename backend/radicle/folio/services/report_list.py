"""The reports there are (RAD-192, ADR 0079): published, waiting to be approved, and the
closed tickets nobody wrote about yet."""

import uuid
from dataclasses import dataclass
from typing import Any

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

import radicle.docket.public as docket
from radicle.folio.db.models import (
    FolioNode,
    FolioSpace,
    FolioSubmission,
    FolioVersion,
    SubmissionStatus,
)
from radicle.folio.services import access
from radicle.folio.services import submissions as sent
from radicle.folio.services.report_doc import DOC_TYPE
from radicle.folio.services.reports import written
from radicle.platform.db.models import User

MAX_REPORTS = 100
RECENT = 40  # closed tickets it looks at to say which ones nobody wrote about
UNWRITTEN = 5


@dataclass(frozen=True)
class Estimate:
    minutes: int
    minutes_max: int
    tokens: int
    tokens_max: int


# What writing one took a Claude: Haiku and Sonnet, 11 to 32 seconds (ADR 0079).
ESTIMATES = {
    "project": Estimate(1, 2, 50_000, 100_000),
    "ticket": Estimate(1, 2, 35_000, 70_000),
}


@dataclass(frozen=True)
class Entry:
    node: FolioNode
    space: str
    title: str
    metadata: dict[str, Any]
    submission_id: uuid.UUID | None = None

    @property
    def project(self) -> str | None:
        return self.metadata.get("docket_project") or None

    @property
    def ticket(self) -> str | None:
        return self.metadata.get("docket_ticket") or None


@dataclass(frozen=True)
class Reports:
    published: list[Entry]
    waiting: list[Entry]  # what the person may approve, or the agent sent
    unwritten: list[docket.TicketSummary]  # closed lately, and no page tells what was done


async def listing(
    db: AsyncSession, user: User, project: str | None = None, ticket: str | None = None
) -> Reports:
    """The reports the person can read, newest first, and the closed tickets without one."""
    about = {"docket_project": project, "docket_ticket": ticket}
    wanted = {k: v.strip().upper() for k, v in about.items() if v}
    of = [FolioVersion.metadata_[k].astext == v for k, v in wanted.items()]
    rows = await db.execute(
        select(FolioNode, FolioSpace.key, FolioVersion)
        .join(FolioVersion, FolioVersion.id == FolioNode.published_version_id)
        .join(FolioSpace, FolioSpace.id == FolioNode.space_id)
        .where(
            FolioVersion.metadata_["doc_type"].astext == DOC_TYPE,
            FolioNode.archived_at.is_(None),
            await access.node_filter(db, user),
            *of,
        )
        .order_by(FolioVersion.created_at.desc(), FolioNode.id)
        .limit(MAX_REPORTS)
    )
    published = [Entry(n, key, n.title, dict(v.metadata_)) for n, key, v in rows.all()]
    waiting = []
    for s in await sent.list_submissions(db, user, SubmissionStatus.pending):
        if s.metadata_.get("doc_type") == DOC_TYPE and wanted.items() <= s.metadata_.items():
            waiting.append(await _submitted(db, s))
    key = wanted.get("docket_project")
    return Reports(published, waiting, await _unwritten(db, user, key) if key else [])


async def _submitted(db: AsyncSession, s: FolioSubmission) -> Entry:
    node = await db.get_one(FolioNode, s.node_id)
    space = await db.get_one(FolioSpace, node.space_id)
    return Entry(node, space.key, s.title, dict(s.metadata_), s.id)


async def _unwritten(db: AsyncSession, user: User, project: str) -> list[docket.TicketSummary]:
    if await docket.get_project(db, project, user) is None:
        return []
    found = await docket.search(
        db,
        f"project = {project} AND category = done AND type != draft ORDER BY resolved DESC",
        user,
        limit=RECENT,
    )
    done = await written(db, [t.id for t in found.tickets])
    # What a ticket with a security level says can't go in a report.
    return [t for t in found.tickets if t.id not in done and not t.restricted][:UNWRITTEN]
