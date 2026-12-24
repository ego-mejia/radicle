"""The pages an agent wrote and a person rewrote, and what someone said when sending one back
(RAD-196, ADR 0078). Docket gathers them with the ones of its tickets."""

import uuid
from collections.abc import Sequence
from datetime import datetime

from sqlalchemy import or_, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import aliased

from radicle.docket.public import Correction, register_corrections
from radicle.folio.db.models import FolioNode, FolioSubmission, FolioVersion, SubmissionStatus
from radicle.folio.services import access, submissions
from radicle.platform.db.models import User, UserKind
from radicle.platform.services.wording import rewrites

MOST = 200


def _uuids(ids: Sequence[str]) -> list[uuid.UUID]:
    found = []
    for i in ids:
        try:
            found.append(uuid.UUID(i))
        except ValueError:
            continue
    return found


def _page(node: FolioNode) -> str:
    return f"/folio/p/{node.id}-{node.slug}"


async def _versions(
    db: AsyncSession, user: User, *, since: datetime | None, ids: Sequence[str] | None
) -> list[Correction]:
    """A version a person published over one an agent wrote."""
    was, writer, editor = aliased(FolioVersion), aliased(User), aliased(User)
    query = (
        select(FolioVersion, was, FolioNode, editor.handle)
        .join(FolioNode, FolioNode.id == FolioVersion.node_id)
        .join(was, (was.node_id == FolioVersion.node_id) & (was.number == FolioVersion.number - 1))
        .join(writer, writer.id == was.author_id)
        .join(editor, editor.id == FolioVersion.author_id)
        .where(
            editor.kind == UserKind.human,
            FolioVersion.by_token.is_(False),
            FolioVersion.restored_from.is_(None),
            or_(writer.kind == UserKind.agent, was.by_token),
            await access.node_filter(db, user),
        )
        .order_by(FolioVersion.created_at.desc())
        .limit(MOST)
    )
    if since is not None:
        query = query.where(FolioVersion.created_at >= since)
    if ids is not None:
        query = query.where(FolioVersion.id.in_(_uuids(ids)))
    return [
        Correction(
            id=str(now.id),
            kind="page",
            title=node.title,
            link=_page(node),
            by=handle,
            at=now.created_at,
            rewrites=rewrites(f"{old.title}\n{old.content_md}", f"{now.title}\n{now.content_md}"),
        )
        for now, old, node, handle in (await db.execute(query)).all()
    ]


async def _reviews(
    db: AsyncSession, user: User, *, since: datetime | None, ids: Sequence[str] | None
) -> list[Correction]:
    """A page sent back with a comment, for who sent it and who may review it."""
    reviewer = aliased(User)
    query = (
        select(FolioSubmission, FolioNode, reviewer.handle)
        .join(FolioNode, FolioNode.id == FolioSubmission.node_id)
        .join(reviewer, reviewer.id == FolioSubmission.reviewed_by)
        .where(
            FolioSubmission.status == SubmissionStatus.rejected,
            FolioSubmission.review_comment.is_not(None),
            await access.node_filter(db, user),
        )
        .order_by(FolioSubmission.decided_at.desc())
        .limit(MOST)
    )
    if since is not None:
        query = query.where(FolioSubmission.decided_at >= since)
    if ids is not None:
        query = query.where(FolioSubmission.id.in_(_uuids(ids)))
    return [
        Correction(
            id=str(s.id),
            kind="review",
            title=s.title,
            link=_page(node),
            by=handle,
            at=s.decided_at or s.created_at,
            said=s.review_comment,
        )
        for s, node, handle in (await db.execute(query)).all()
        if s.submitted_by == user.id or await submissions.can_review(db, user, s)
    ]


def register() -> None:
    register_corrections("page", _versions)
    register_corrections("review", _reviews)
