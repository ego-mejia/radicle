"""Tidying a space over REST (RAD-195, ADR 0077): what stands out in its pages, the plans an
agent proposes and what a person decides about each change."""

import uuid
from typing import Literal

from fastapi import APIRouter, Query
from pydantic import Field

from radicle.folio.api.publishing import BlockChangeOut
from radicle.folio.api.spaces import NodeRef, _ref
from radicle.folio.db.cleanups import CleanupStatus, FolioCleanup
from radicle.folio.db.models import FolioNode, FolioSpace, FolioVersion, NodeKind
from radicle.folio.services import (
    cleanup_scan,
    cleanups,
    nodes,
    publishing,
    schema,
    spaces,
    versions,
)
from radicle.platform import authz
from radicle.platform.api.deps import CurrentPrincipal, Db
from radicle.platform.api.schemas import Input, Output, Page, UtcDatetime
from radicle.platform.db.models import AuditApp, User
from radicle.platform.errors import NotFound
from radicle.platform.services import audit

router = APIRouter(tags=["folio"])

Action = Literal["trash", "archive", "merge", "move", "rename"]
State = Literal["proposed", "applied", "skipped", "failed", "undone"]
Status = Literal["pending", "applied", "discarded", "undone", "superseded"]
Signal = Literal["empty", "untitled", "forgotten_draft", "unread", "outdated", "alike"]


class AlikeOut(Output):
    id: uuid.UUID
    title: str
    score: float = Field(description="How much of the shorter page the other one says, 0 to 1")
    same_title: bool


class PageFactsOut(NodeRef):
    path: list[str]
    words: int | None = Field(description="Null for what isn't written as text")
    updated_at: UtcDatetime
    author: str | None
    reads: int = Field(description="In the last 60 days")
    inside: int = Field(description="Pages right under it")
    signals: list[Signal]
    alike: list[AlikeOut]
    said_no: list[Action] = Field(description="What a person already left out for this page")


class CleanupEstimateOut(Output):
    minutes: int
    minutes_max: int
    tokens: int
    tokens_max: int


class CleanupScanOut(Output):
    space: str
    pages: int
    flagged: int
    estimate: CleanupEstimateOut
    items: list[PageFactsOut]


class CleanupChangeIn(Input):
    action: Action
    page: uuid.UUID
    reason: str
    into: uuid.UUID | None = Field(default=None, description="merge: the page that stays")
    content_md: str | None = Field(default=None, description="merge: what that page will say")
    parent: uuid.UUID | None = Field(default=None, description="move: null for the root")
    space: str | None = Field(default=None, description="move: another space's key")
    title: str | None = Field(default=None, description="rename: the new title")


class CleanupIn(Input):
    summary: str = ""
    changes: list[CleanupChangeIn]


class CleanupChangeOut(Output):
    action: Action
    page: NodeRef | None = Field(description="Null when you can't see it")
    was: str | None = Field(description="Its title when the plan was written")
    into: NodeRef | None
    parent: NodeRef | None
    space: str | None
    title: str | None
    rewrites: bool = Field(description="A merge that changes what the other page says")
    reason: str
    state: State
    error: str | None


class CleanupOut(Output):
    id: uuid.UUID
    space: str
    space_name: str
    status: Status
    summary: str
    pages: int
    proposed_by: str
    created_at: UtcDatetime
    decided_by: str | None
    decided_at: UtcDatetime | None
    comment: str | None
    can_decide: bool
    changes: list[CleanupChangeOut]


class CleanupApplyIn(Input):
    changes: list[int] = Field(description="Which ones to make, counting from 0")


class CleanupDiscardIn(Input):
    comment: str | None = None


class CleanupRewriteOut(Output):
    into: NodeRef
    blocks: list[BlockChangeOut] = Field(description="Against what the page says now")


async def _reader(db: Db, principal: CurrentPrincipal) -> User:
    (await authz.authorize(db, principal.user, "folio", "folio.read")).raise_if_denied()
    return principal.user


async def _out(db: Db, user: User, plan: FolioCleanup) -> CleanupOut:
    seen = await cleanups.pages_of(db, user, plan)
    space = await db.get_one(FolioSpace, plan.space_id)
    author = await db.get_one(User, plan.proposed_by)
    decider = await db.get(User, plan.decided_by) if plan.decided_by else None

    def ref(value: str | None) -> NodeRef | None:
        node = seen.get(value) if value else None
        return _ref(node) if node else None

    return CleanupOut(
        id=plan.id,
        space=space.key,
        space_name=space.name,
        status=plan.status.value,
        summary=plan.summary,
        pages=plan.pages,
        proposed_by=author.handle,
        created_at=plan.created_at,
        decided_by=decider.handle if decider else None,
        decided_at=plan.decided_at,
        comment=plan.comment,
        can_decide=await cleanups.can_decide(db, user, plan),
        changes=[
            CleanupChangeOut(
                action=c["action"],
                page=ref(c["page"]),
                was=c["was"] if c["page"] in seen else None,
                into=ref(c.get("into")),
                parent=ref(c.get("parent")),
                space=c.get("space"),
                title=c.get("title") if c["page"] in seen else None,
                rewrites=bool(c.get("content")),
                reason=c["reason"] if c["page"] in seen else "",
                state=c["state"],
                error=c.get("error") if c["page"] in seen else None,
            )
            for c in plan.changes
        ],
    )


@router.get("/spaces/{key}/cleanup-scan", response_model=CleanupScanOut)
async def scan_space(key: str, principal: CurrentPrincipal, db: Db) -> CleanupScanOut:
    """What stands out in the space's pages: empty, forgotten, unread, alike. Facts for an
    agent to think about, and about how much reading them costs. For who writes in it."""
    user = await _reader(db, principal)
    space = await spaces.get_space(db, user, key)
    found = await cleanup_scan.scan(db, user, space)
    no = await cleanups.said_no(db, space)
    guess = cleanups.estimate(found)
    pages = [f for f in found if f.node.kind != NodeKind.folder]
    return CleanupScanOut(
        space=space.key,
        pages=len(pages),
        flagged=sum(1 for f in pages if f.signals),
        estimate=CleanupEstimateOut(
            minutes=guess.minutes,
            minutes_max=guess.minutes_max,
            tokens=guess.tokens,
            tokens_max=guess.tokens_max,
        ),
        items=[
            PageFactsOut(
                **_ref(f.node).model_dump(),
                path=f.path,
                words=f.words,
                updated_at=f.updated_at,
                author=f.author,
                reads=f.reads,
                inside=f.inside,
                signals=f.signals,
                alike=[
                    AlikeOut(id=a.id, title=a.title, score=a.score, same_title=a.same_title)
                    for a in f.alike
                ],
                said_no=sorted(set(no.get(f.node.id, []))),
            )
            for f in found
        ],
    )


@router.post("/spaces/{key}/cleanups", response_model=CleanupOut, status_code=201)
async def propose_cleanup(
    key: str, body: CleanupIn, principal: CurrentPrincipal, db: Db
) -> CleanupOut:
    """Send a plan to To approve. Nothing changes until an admin of the space picks what to
    do. A new plan replaces the one you had waiting for this space."""
    user = await _reader(db, principal)
    space = await spaces.get_space(db, user, key)
    changes = [cleanups.Change(**c.model_dump()) for c in body.changes]
    plan = await cleanups.propose(db, user, space, changes, summary=body.summary)
    return await _out(db, user, plan)


@router.get("/cleanups", response_model=Page[CleanupOut])
async def list_cleanups(
    principal: CurrentPrincipal,
    db: Db,
    status: Status | None = None,
    space: str | None = Query(default=None, description="Space key"),
    limit: int = Query(default=20, ge=1, le=100),
) -> Page[CleanupOut]:
    """Yours, and those of the spaces you administer, newest first."""
    user = await _reader(db, principal)
    rows = await cleanups.listing(
        db,
        user,
        status=CleanupStatus(status) if status else None,
        space=await spaces.get_space(db, user, space) if space else None,
        limit=limit,
    )
    return Page(items=[await _out(db, user, p) for p in rows])


@router.get("/cleanups/{plan_id}", response_model=CleanupOut)
async def get_cleanup(plan_id: uuid.UUID, principal: CurrentPrincipal, db: Db) -> CleanupOut:
    user = await _reader(db, principal)
    return await _out(db, user, await cleanups.get(db, user, plan_id))


@router.get("/cleanups/{plan_id}/changes/{index}", response_model=CleanupRewriteOut)
async def get_cleanup_rewrite(
    plan_id: uuid.UUID, index: int, principal: CurrentPrincipal, db: Db
) -> CleanupRewriteOut:
    """What a merge writes in the page that stays, block by block."""
    user = await _reader(db, principal)
    plan = await cleanups.get(db, user, plan_id)
    change = plan.changes[index] if 0 <= index < len(plan.changes) else {}
    if not change.get("content"):
        raise NotFound(f"Change {index} doesn't rewrite a page.", code="rewrite_not_found")
    into: FolioNode = await nodes.get_node(db, user, uuid.UUID(change["into"]))
    now = await publishing.current_version(db, into)
    empty = FolioVersion(title="", content_json=schema.empty(), metadata_={}, number=0)
    after = FolioVersion(title="", content_json=change["content"], metadata_={})
    diff = versions.diff_versions(now or empty, after)
    return CleanupRewriteOut(
        into=_ref(into), blocks=[BlockChangeOut(op=b.op, block=b.block) for b in diff.blocks]
    )


@router.post("/cleanups/{plan_id}/apply", response_model=CleanupOut)
async def apply_cleanup(
    plan_id: uuid.UUID, body: CleanupApplyIn, principal: CurrentPrincipal, db: Db
) -> CleanupOut:
    """Make the changes you left marked. One that can't be made any more says why."""
    user = await _reader(db, principal)
    plan = await cleanups.apply(db, user, await cleanups.get(db, user, plan_id), body.changes)
    _record(db, user, "folio.cleanup_apply", plan)
    return await _out(db, user, plan)


@router.post("/cleanups/{plan_id}/discard", response_model=CleanupOut)
async def discard_cleanup(
    plan_id: uuid.UUID, body: CleanupDiscardIn, principal: CurrentPrincipal, db: Db
) -> CleanupOut:
    """Leave everything as it is. The agent won't propose the same again."""
    user = await _reader(db, principal)
    plan = await cleanups.get(db, user, plan_id)
    return await _out(db, user, await cleanups.discard(db, user, plan, comment=body.comment))


@router.post("/cleanups/{plan_id}/undo", response_model=CleanupOut)
async def undo_cleanup(plan_id: uuid.UUID, principal: CurrentPrincipal, db: Db) -> CleanupOut:
    """Put back everything the plan changed, but what someone changed again since."""
    user = await _reader(db, principal)
    plan = await cleanups.undo(db, user, await cleanups.get(db, user, plan_id))
    _record(db, user, "folio.cleanup_undo", plan)
    return await _out(db, user, plan)


def _record(db: Db, user: User, action: str, plan: FolioCleanup) -> None:
    states = [c["state"] for c in plan.changes]
    audit.record(
        db,
        user,
        action,
        target_type="folio_cleanup",
        target_id=plan.id,
        after={s: states.count(s) for s in sorted(set(states))},
        app=AuditApp.folio,
    )
