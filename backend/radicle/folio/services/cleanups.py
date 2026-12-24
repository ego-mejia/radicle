"""Cleanup plans (RAD-195, ADR 0077). An agent proposes changes to a space's pages; a person
picks which ones, Radicle makes them, and the whole plan can be undone."""

import uuid
from collections import Counter
from collections.abc import Sequence
from dataclasses import dataclass
from typing import Any

from sqlalchemy import func, select, update
from sqlalchemy.ext.asyncio import AsyncSession

from radicle.folio.db.cleanups import CleanupStatus, FolioCleanup
from radicle.folio.db.models import FolioNode, FolioSpace, NodeKind, NodeStatus
from radicle.folio.services import access, cleanup_apply, nodes, notices, spaces
from radicle.folio.services.cleanup_scan import PageFacts
from radicle.folio.services.parse_markdown import from_markdown
from radicle.platform.db.models import User, UserKind, utcnow
from radicle.platform.errors import Conflict, Forbidden, NotFound, ProblemError, ValidationFailed

ACTIONS = ("trash", "archive", "merge", "move", "rename")
LEAVE = frozenset({"trash", "archive", "merge"})  # the page is no longer where it was
MAX_CHANGES = 100
REASON_MAX = 300
PAGES = (NodeKind.page, NodeKind.blog_post)
# What working as Atlas takes, measured on a space of 20 pages: 30 s and 19 to 38 thousand
# tokens with two models (ADR 0077). Longer spaces are a guess from there.
TOKENS_BASE, TOKENS_PAGE, TOKENS_READ, TOKENS_WORD = 20_000, 60, 500, 1.5
MINUTES_BASE, MINUTES_READ = 1, 0.1


@dataclass(frozen=True)
class Change:
    action: str
    page: uuid.UUID
    reason: str
    into: uuid.UUID | None = None  # merge: the page that stays
    parent: uuid.UUID | None = None  # move: null is the root
    space: str | None = None  # move: another space
    title: str | None = None  # rename
    content_md: str | None = None  # merge: what the page that stays will say


@dataclass(frozen=True)
class Estimate:
    minutes: int
    minutes_max: int
    tokens: int
    tokens_max: int


def _bad(i: int, field: str, message: str) -> ValidationFailed:
    where = f"changes.{i}.{field}"
    return ValidationFailed(
        f"Change {i + 1}: {message}", errors=[{"field": where, "message": "invalid"}]
    )


def estimate(pages: Sequence[PageFacts]) -> Estimate:
    """What reading them costs the agent of whoever asks: the pages that stand out, and at
    most all of them. Approximate."""
    flagged = [p for p in pages if p.signals]

    def cost(read: Sequence[PageFacts]) -> tuple[int, int]:
        words = sum(p.words or 0 for p in read)
        listed = TOKENS_BASE + TOKENS_PAGE * len(pages)
        tokens = listed + TOKENS_READ * len(read) + TOKENS_WORD * words
        return round(MINUTES_BASE + MINUTES_READ * len(read)), round(tokens / 1000) * 1000

    (minutes, tokens), (minutes_max, tokens_max) = cost(flagged), cost(pages)
    return Estimate(minutes, max(minutes_max, minutes * 2), tokens, max(tokens_max, tokens))


async def _checked(
    db: AsyncSession, user: User, space: FolioSpace, changes: Sequence[Change]
) -> list[dict[str, Any]]:
    """Each change as it is kept, or what is wrong with the first one that can't be made."""
    if not 1 <= len(changes) <= MAX_CHANGES:
        raise ValidationFailed(
            f"A plan has 1 to {MAX_CHANGES} changes; this one has {len(changes)}.",
            errors=[{"field": "changes", "message": "invalid"}],
        )
    leaving = {c.page for c in changes if c.action in LEAVE}
    out_of_place = leaving | {c.page for c in changes if c.action == "move"}
    repeated = Counter((c.page, c.action in LEAVE or c.action) for c in changes)
    rows = await db.scalars(
        select(FolioNode).where(
            FolioNode.space_id == space.id,
            FolioNode.archived_at.is_(None),
            await access.node_filter(db, user),
        )
    )
    pages = {n.id: n for n in rows}
    out = []
    for i, c in enumerate(changes):
        node = pages.get(c.page)
        if c.action not in ACTIONS:
            raise _bad(i, "action", f"'{c.action}' isn't one of {', '.join(ACTIONS)}.")
        if node is None:
            raise _bad(i, "page", f"{c.page} isn't a page of {space.key} you can see.")
        if not c.reason.strip() or len(c.reason) > REASON_MAX:
            raise _bad(i, "reason", f"Say why in 1 to {REASON_MAX} characters.")
        if repeated[(c.page, c.action in LEAVE or c.action)] > 1 or (
            c.page in leaving and c.action not in LEAVE
        ):
            raise _bad(i, "page", f"'{node.title}' already has another change in this plan.")
        if c.action in LEAVE and node.status == NodeStatus.verified:
            raise _bad(
                i, "page", f"A person verified '{node.title}' until {node.verified_until}: keep it."
            )
        if c.action in ("trash", "merge"):
            inside = [n for n in pages.values() if n.parent_id == node.id]
            if left := [n.title for n in inside if n.id not in out_of_place]:
                raise _bad(
                    i,
                    "page",
                    f"'{node.title}' has pages inside ({', '.join(left[:3])}) that would go with "
                    "it. Give each one its own change, or archive it instead.",
                )
        kept: dict[str, Any] = {"action": c.action, "page": str(c.page), "reason": c.reason.strip()}
        if c.action == "merge":
            kept |= _merge(i, c, node, pages, leaving)
        elif c.action == "move":
            kept |= await _move(db, user, i, c, node, pages, leaving)
        elif c.action == "rename":
            title = (c.title or "").strip()
            if not 1 <= len(title) <= nodes.TITLE_MAX or title == node.title:
                raise _bad(i, "title", f"Give '{node.title}' a new title.")
            kept["title"] = title
        out.append(kept | {"was": node.title, "state": "proposed"})
    return out


def _merge(
    i: int,
    c: Change,
    node: FolioNode,
    pages: dict[uuid.UUID, FolioNode],
    leaving: set[uuid.UUID],
) -> dict[str, Any]:
    into = pages.get(c.into) if c.into else None
    if into is None or into.id == node.id or into.id in leaving:
        raise _bad(i, "into", "Say which page stays: another one of this space, not leaving it.")
    if node.kind not in PAGES or into.kind not in PAGES:
        raise _bad(i, "into", "Only pages and posts can be merged.")
    kept: dict[str, Any] = {"into": str(into.id)}
    if c.content_md is not None:
        if into.published_version_id is None:
            raise _bad(i, "content_md", f"'{into.title}' isn't published: edit its draft instead.")
        kept["content"] = from_markdown(c.content_md)
    return kept


async def _move(
    db: AsyncSession,
    user: User,
    i: int,
    c: Change,
    node: FolioNode,
    pages: dict[uuid.UUID, FolioNode],
    leaving: set[uuid.UUID],
) -> dict[str, Any]:
    target = await spaces.get_space(db, user, c.space) if c.space else None
    if target is not None and target.id != node.space_id:
        if c.parent and (
            (parent := await db.get(FolioNode, c.parent)) is None
            or parent.space_id != target.id
            or not await access.can_view(db, user, c.parent)
        ):
            raise _bad(i, "parent", f"{c.parent} isn't in {target.key}.")
        return {"space": target.key, "parent": str(c.parent) if c.parent else None}
    if c.parent == node.parent_id:
        raise _bad(i, "parent", f"'{node.title}' is already there.")
    if c.parent and (c.parent not in pages or c.parent in leaving or c.parent == node.id):
        raise _bad(i, "parent", "Move it inside a page or folder of this space that stays.")
    return {"parent": str(c.parent) if c.parent else None}


async def propose(
    db: AsyncSession, user: User, space: FolioSpace, changes: Sequence[Change], *, summary: str = ""
) -> FolioCleanup:
    """A plan that waits in To approve. An earlier one of yours for this space, still
    waiting, gives way to it."""
    await access.require_create(db, user, space)
    kept = await _checked(db, user, space, changes)
    await db.execute(
        update(FolioCleanup)
        .where(
            FolioCleanup.space_id == space.id,
            FolioCleanup.proposed_by == user.id,
            FolioCleanup.status == CleanupStatus.pending,
        )
        .values(status=CleanupStatus.superseded, decided_at=utcnow())
    )
    pages = await db.scalar(
        select(func.count(FolioNode.id)).where(
            FolioNode.space_id == space.id,
            FolioNode.kind != NodeKind.folder,
            FolioNode.archived_at.is_(None),
            await access.node_filter(db, user),
        )
    )
    plan = FolioCleanup(
        space_id=space.id,
        status=CleanupStatus.pending,
        summary=summary.strip()[:1000],
        pages=pages or 0,
        changes=kept,
        proposed_by=user.id,
    )
    db.add(plan)
    await db.flush()
    await notices.cleanup_pending(db, user, space, plan.id)
    return plan


async def can_decide(db: AsyncSession, user: User, plan: FolioCleanup) -> bool:
    """People who administer the space and may write in it; never an agent."""
    space = await db.get_one(FolioSpace, plan.space_id)
    needed = {"admin", "create", "delete_any"}
    return user.kind == UserKind.human and needed <= await access.space_permissions(db, user, space)


async def listing(
    db: AsyncSession,
    user: User,
    *,
    status: CleanupStatus | None = None,
    space: FolioSpace | None = None,
    limit: int = 50,
) -> list[FolioCleanup]:
    """The plans you proposed and those of the spaces you administer, newest first."""
    query = select(FolioCleanup).order_by(FolioCleanup.created_at.desc())
    if status is not None:
        query = query.where(FolioCleanup.status == status)
    if space is not None:
        query = query.where(FolioCleanup.space_id == space.id)
    query = query.where(FolioCleanup.space_id.in_(await access.visible_space_ids(db, user)))
    return [
        p
        for p in await db.scalars(query.limit(200))
        if p.proposed_by == user.id or await can_decide(db, user, p)
    ][:limit]


async def get(db: AsyncSession, user: User, plan_id: uuid.UUID) -> FolioCleanup:
    plan = await db.get(FolioCleanup, plan_id, populate_existing=True)
    if plan is None or not (plan.proposed_by == user.id or await can_decide(db, user, plan)):
        raise NotFound(f"Cleanup plan {plan_id} not found.", code="cleanup_not_found")
    return plan


async def _decide(db: AsyncSession, user: User, plan: FolioCleanup, status: CleanupStatus) -> None:
    space = await db.get_one(FolioSpace, plan.space_id)
    if not await can_decide(db, user, plan):
        raise Forbidden(
            f"Only a person who administers {space.name} decides on this plan.",
            code="reviewers_only",
        )
    await db.refresh(plan, with_for_update=True)
    if plan.status != status:
        raise Conflict(f"This plan is already {plan.status.value}.", code="cleanup_decided")


async def said_no(db: AsyncSession, space: FolioSpace) -> dict[uuid.UUID, list[str]]:
    """What a person already left out, by page, so nobody proposes it again."""
    plans = await db.scalars(
        select(FolioCleanup)
        .where(
            FolioCleanup.space_id == space.id,
            FolioCleanup.status.in_([CleanupStatus.applied, CleanupStatus.discarded]),
        )
        .order_by(FolioCleanup.created_at.desc())
        .limit(20)
    )
    out: dict[uuid.UUID, list[str]] = {}
    for plan in plans:
        for c in plan.changes:
            if c["state"] == "skipped":
                out.setdefault(uuid.UUID(c["page"]), []).append(c["action"])
    return out


async def apply(
    db: AsyncSession, user: User, plan: FolioCleanup, picked: Sequence[int]
) -> FolioCleanup:
    """Make the changes the person left marked. One that can't be made any more says why and
    doesn't stop the others."""
    await _decide(db, user, plan, CleanupStatus.pending)
    wanted = set(picked)
    if not wanted or not wanted <= set(range(len(plan.changes))):
        raise ValidationFailed(
            f"Pick from 0 to {len(plan.changes) - 1}, or discard the plan.",
            errors=[{"field": "changes", "message": "invalid"}],
        )
    author = await db.get_one(User, plan.proposed_by)
    changes = [dict(c) for c in plan.changes]
    for i in range(len(changes)):
        if i not in wanted:
            changes[i]["state"] = "skipped"
    for i in await cleanup_apply.in_order(db, changes, wanted):
        change = changes[i]
        try:
            async with db.begin_nested():
                change["before"] = await cleanup_apply.make(db, user, author, change)
            change["state"] = "applied"
        except ProblemError as exc:
            change["state"], change["error"] = "failed", exc.detail
    return await _close(db, user, plan, CleanupStatus.applied, changes)


async def discard(
    db: AsyncSession, user: User, plan: FolioCleanup, *, comment: str | None = None
) -> FolioCleanup:
    await _decide(db, user, plan, CleanupStatus.pending)
    plan.comment = (comment or "").strip()[:1000] or None
    changes = [c | {"state": "skipped"} for c in plan.changes]
    return await _close(db, user, plan, CleanupStatus.discarded, changes)


async def undo(db: AsyncSession, user: User, plan: FolioCleanup) -> FolioCleanup:
    """Put back everything the plan changed, the last first. What someone changed again since
    stays as they left it, and says so."""
    await _decide(db, user, plan, CleanupStatus.applied)
    changes = [dict(c) for c in plan.changes]
    done = [i for i, c in enumerate(changes) if c["state"] == "applied"]
    for i in reversed(await cleanup_apply.in_order(db, changes, set(done))):
        change = changes[i]
        try:
            async with db.begin_nested():
                await cleanup_apply.put_back(db, user, change)
            change["state"] = "undone"
        except ProblemError as exc:
            change["error"] = exc.detail
    return await _close(db, user, plan, CleanupStatus.undone, changes)


async def _close(
    db: AsyncSession,
    user: User,
    plan: FolioCleanup,
    status: CleanupStatus,
    changes: list[dict[str, Any]],
) -> FolioCleanup:
    plan.status, plan.changes = status, changes
    plan.decided_by, plan.decided_at = user.id, utcnow()
    await db.flush()
    return plan


async def pages_of(db: AsyncSession, user: User, plan: FolioCleanup) -> dict[str, FolioNode]:
    """The pages a plan names, by id. The ones you can't see are not there; the ones it put
    in the trash are, for whoever may restore them."""
    ids = {
        uuid.UUID(v) for c in plan.changes for k in ("page", "into", "parent") if (v := c.get(k))
    }
    space = await db.get_one(FolioSpace, plan.space_id)
    trashed = await access.trashed_nodes(db, user, space)
    seen = (await access.node_filter(db, user)) | trashed
    rows = await db.scalars(select(FolioNode).where(FolioNode.id.in_(ids), seen))
    return {str(n.id): n for n in rows}
