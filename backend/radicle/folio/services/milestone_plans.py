"""The plan of a milestone (RAD-212, ADR 0083): a Docs page tied to it. Writing it makes a
draft; it is validated when a person publishes that version, here or in To approve. So its
state and its history are the ones Docs already keeps."""

import uuid
from dataclasses import dataclass, field
from typing import Any

from sqlalchemy import select, update
from sqlalchemy.ext.asyncio import AsyncSession

import radicle.docket.public as docket
from radicle.folio.db.milestone_plans import FolioMilestonePlan
from radicle.folio.db.models import (
    FolioDraft,
    FolioNode,
    FolioSubmission,
    FolioVersion,
    NodeKind,
    SubmissionStatus,
)
from radicle.folio.services import access, catalogs, drafts, nodes, plan_doc, publishing
from radicle.folio.services import submissions as sent
from radicle.folio.services import versions as page_versions
from radicle.folio.services.metadata import can_own
from radicle.folio.services.plan_doc import DOC_TYPE, Lang
from radicle.folio.services.reports import project_space
from radicle.platform.db.models import User, UserKind, utcnow
from radicle.platform.errors import Conflict, Forbidden, NotFound, ValidationFailed
from radicle.platform.request_context import by_token


@dataclass
class Plan:
    milestone: docket.MilestoneSummary
    can_write: bool
    node: FolioNode | None = None
    # There is one, on a page this person can't open.
    hidden: bool = False
    validated: FolioVersion | None = None
    # What changed since, for who may edit the page or decide on it.
    draft: FolioDraft | None = None
    waiting: FolioSubmission | None = None
    can_edit: bool = False
    can_approve: bool = False  # what waits in To approve
    history: list[FolioVersion] = field(default_factory=list)  # newest first


@dataclass(frozen=True)
class Written:
    """What to write. Without `content_md`, a new plan starts from its headings."""

    content_md: str | None = None
    title: str | None = None
    language: Lang = "en"
    space: str | None = None
    owner: str | None = None
    note: str | None = None


def may_validate(user: User, plan: Plan) -> bool:
    """There is something to validate, and this person decides on it."""
    decides = (plan.draft and plan.can_edit) or (plan.waiting and plan.can_approve)
    return user.kind == UserKind.human and bool(decides)


def is_validated(version: FolioVersion) -> bool:
    """A person read it: they approved it, or published it themselves and not through a
    token, as their Claude would."""
    return version.approved_by is not None or not version.by_token


def _invalid(name: str, message: str, code: str = "validation_failed") -> ValidationFailed:
    return ValidationFailed(message, code=code, errors=[{"field": name, "message": "invalid"}])


async def _milestone(
    db: AsyncSession, user: User, project: str, name: str
) -> docket.MilestoneSummary:
    found = await docket.get_milestone(db, project, name, user)
    if found is None:
        raise NotFound(
            f"Milestone {name} not found in {project.upper()}, or you can't see it.",
            code="milestone_not_found",
        )
    return found


async def _page(db: AsyncSession, milestone: uuid.UUID) -> FolioNode | None:
    """Its page, unless someone threw it away or archived it."""
    return await db.scalar(
        select(FolioNode)
        .join(FolioMilestonePlan, FolioMilestonePlan.node_id == FolioNode.id)
        .where(
            FolioMilestonePlan.milestone_id == milestone,
            FolioNode.deleted_at.is_(None),
            FolioNode.archived_at.is_(None),
        )
    )


async def get(db: AsyncSession, user: User, project: str, name: str) -> Plan:
    milestone = await _milestone(db, user, project, name)
    plan = Plan(milestone, can_write=await docket.can_plan(db, milestone.project, user))
    node = await _page(db, milestone.id)
    if node is None:
        return plan
    if not await access.can_view(db, user, node.id):
        plan.hidden = True
        return plan
    plan.node = node
    plan.can_edit = await access.may_edit(db, user, node)
    plan.history = await page_versions.list_versions(db, node)
    plan.validated = next((v for v in plan.history if is_validated(v)), None)
    for submission in await db.scalars(
        select(FolioSubmission)
        .where(
            FolioSubmission.node_id == node.id, FolioSubmission.status == SubmissionStatus.pending
        )
        .order_by(FolioSubmission.created_at.desc())
        .limit(1)
    ):
        plan.can_approve = await sent.can_review(db, user, submission)
        if plan.can_approve or submission.submitted_by == user.id:
            plan.waiting = submission
    if plan.can_edit:
        draft = await db.get(FolioDraft, node.id)
        if draft and (plan.validated is None or draft.content_json != plan.validated.content_json):
            plan.draft = draft
    return plan


async def write(
    db: AsyncSession, user: User, project: str, name: str, data: Written, *, send: bool = False
) -> Plan:
    """Write the plan's draft, on a new page if it has none. With `send` it goes to To
    approve, whoever wrote it: it doesn't count until a person reads it."""
    plan = await get(db, user, project, name)
    _require_write(plan)
    if plan.node is not None and data.content_md is None:
        raise Conflict(
            f"{plan.milestone.name} already has a plan: '{plan.node.title}'. To change it, send "
            "content_md.",
            code="plan_exists",
        )
    milestone, node = plan.milestone, plan.node
    say = plan_doc.TEXT[data.language]
    named = {"name": milestone.name, "project": milestone.project}
    before: dict[str, Any] = {}
    if node is not None:
        before = dict((await drafts.get_draft(db, node)).metadata)
        before = before or (dict(plan.validated.metadata_) if plan.validated else {})
    title = (data.title or before.get("title") or say["title"].format(**named)).strip()
    if node is None:
        home = await project_space(db, user, data.space, milestone.project)
        node = await nodes.create_node(db, user, home, kind=NodeKind.page, title=title)
        await _tie(db, user, milestone.id, node)
    elif title != node.title:
        await nodes.update_node(db, user, node, nodes.NodeChanges(title=title))
    metadata = {
        "description": say["about"].format(**named),
        "labels": [DOC_TYPE],
        "audiences": [await catalogs.default_audience(db)],
        "language": data.language,
        "owner": await _owner(db, user, data.owner),
    } | before
    metadata |= {
        "title": title,
        "doc_type": DOC_TYPE,
        "docket_project": milestone.project,
        "docket_milestones": [milestone.name],
    }
    if data.owner:
        metadata["owner"] = await _owner(db, user, data.owner)
    content = plan_doc.write(data.content_md, milestone.project, milestone.name, data.language)
    await drafts.save_draft(db, user, node, content_json=content, metadata=metadata)
    if send:
        await sent.submit(db, user, node, change_note=data.note)
    return await get(db, user, project, name)


def _require_write(plan: Plan) -> None:
    if not plan.can_write:
        raise Forbidden(
            f"You need to be able to edit the tickets of {plan.milestone.project} to write its "
            "plans. Ask a project admin.",
            code="missing_permission",
        )
    _require_open(plan)


def _require_open(plan: Plan) -> None:
    if plan.hidden:
        raise Forbidden(
            f"{plan.milestone.name} has a plan on a page you can't open. Ask an admin of Docs.",
            code="plan_hidden",
        )


async def _owner(db: AsyncSession, user: User, said: str | None) -> str:
    handle = (said or "").strip().lstrip("@").lower()
    if handle and not await can_own(db, handle):
        raise _invalid(
            "owner", f"@{handle} can't own a page: it takes an active person who can read Docs."
        )
    return handle or (user.handle if user.kind == UserKind.human else "")


async def _tie(db: AsyncSession, user: User, milestone: uuid.UUID, node: FolioNode) -> None:
    row = await db.get(FolioMilestonePlan, milestone)
    if row is None:
        db.add(FolioMilestonePlan(milestone_id=milestone, node_id=node.id, created_by=user.id))
    else:
        row.node_id, row.created_by, row.created_at = node.id, user.id, utcnow()
    await db.flush()


async def use_page(
    db: AsyncSession, user: User, project: str, name: str, node_id: uuid.UUID
) -> Plan:
    """Tie a page that already exists: from now on it is the plan. The one it had stays in
    Docs as an ordinary page."""
    plan = await get(db, user, project, name)
    _require_write(plan)
    node = await nodes.get_node(db, user, node_id)
    if node.kind != NodeKind.page:
        raise _invalid("node_id", f"'{node.title}' is not a page. A plan is a page of Docs.")
    taken = await db.scalar(
        select(FolioMilestonePlan.milestone_id).where(FolioMilestonePlan.node_id == node.id)
    )
    if taken is not None and taken != plan.milestone.id:
        raise Conflict(
            f"'{node.title}' is already the plan of another milestone.", code="plan_elsewhere"
        )
    await _tie(db, user, plan.milestone.id, node)
    return await get(db, user, project, name)


async def untie(db: AsyncSession, user: User, project: str, name: str) -> None:
    """The milestone goes without a plan; its page stays in Docs."""
    plan = await get(db, user, project, name)
    _require_write(plan)
    row = await db.get(FolioMilestonePlan, plan.milestone.id)
    if row is not None:
        await db.delete(row)
        await db.flush()


async def validate(
    db: AsyncSession, user: User, project: str, name: str, *, note: str | None = None
) -> Plan:
    """A person says the plan is good: what is written becomes the version that counts. They
    do it in the app, never their Claude for them."""
    plan = await get(db, user, project, name)
    if user.kind != UserKind.human or by_token.get():
        raise Forbidden(
            "A person validates the plan in the app, after reading it.", code="validate_in_app"
        )
    _require_open(plan)
    if plan.node is None:
        raise NotFound(f"{plan.milestone.name} has no plan yet.", code="plan_not_found")
    waiting, draft = plan.waiting, plan.draft
    as_sent = waiting and (draft is None or waiting.content_json == draft.content_json)
    if waiting and as_sent and plan.can_approve:
        await sent.approve(db, user, waiting, comment=note)
    elif draft is None and plan.validated is not None:
        raise Conflict("The plan is validated, with nothing new since.", code="already_validated")
    else:
        await publishing.publish(db, user, plan.node, change_note=note, confirm=True)
        # What was sent before this is part of it, or was left out on purpose.
        await db.execute(
            update(FolioSubmission)
            .where(
                FolioSubmission.node_id == plan.node.id,
                FolioSubmission.status == SubmissionStatus.pending,
            )
            .values(status=SubmissionStatus.superseded, decided_at=utcnow())
        )
        await db.flush()
    return await get(db, user, project, name)
