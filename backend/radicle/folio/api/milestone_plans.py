"""The plan of a milestone over REST (RAD-212, ADR 0083)."""

import uuid
from typing import Any, Literal

from fastapi import APIRouter, Depends, Query, Response
from pydantic import Field

import radicle.docket.public as docket
from radicle.folio.api.publishing import BlockChangeOut
from radicle.folio.api.spaces import NodeRef, _ref
from radicle.folio.api.ui_elements import reads_docs
from radicle.folio.db.models import FolioVersion
from radicle.folio.services import convert, milestone_plans, plan_prompt, versions
from radicle.folio.services.milestone_plans import Plan
from radicle.folio.services.ticket_links import page_path
from radicle.platform.api.deps import CurrentPrincipal, Db
from radicle.platform.api.schemas import Input, Output, UtcDatetime
from radicle.platform.db.models import User
from radicle.platform.errors import Conflict

router = APIRouter(
    prefix="/plans/{project}/{milestone}", tags=["folio"], dependencies=[Depends(reads_docs)]
)


class PlanVersionOut(Output):
    number: int
    by: str = Field(description="Who validated it, or published it")
    author: str = Field(description="Who wrote it, which may be an agent")
    note: str | None
    at: UtcDatetime
    validated: bool = Field(description="A person read it. False: an agent's token published it")


class PlanTextOut(Output):
    content_json: dict[str, Any]
    content_md: str
    by: str | None = Field(description="Who wrote it last")
    at: UtcDatetime
    note: str | None = Field(description="What they said about it")


class MilestonePlanOut(Output):
    project: str
    milestone: str
    state: Literal["none", "hidden", "draft", "validated"] = Field(
        description="hidden: there is one, on a page you can't open. draft: nobody has "
        "validated it yet"
    )
    page: NodeRef | None
    url: str | None = Field(description="Its page in Docs")
    validated: PlanTextOut | None = Field(description="The version that counts")
    validated_version: PlanVersionOut | None
    draft: PlanTextOut | None = Field(
        description="What was written after it, for who may edit the page or decide on it"
    )
    changes: list[BlockChangeOut] = Field(
        description="The draft against the version that counts, block by block; empty without both"
    )
    submission_id: uuid.UUID | None = Field(description="Set while it waits in To approve")
    can_write: bool
    can_validate: bool = Field(description="There is something to validate, and you may")
    history: list[PlanVersionOut] = Field(description="Newest first")


class MilestonePlanIn(Input):
    content_md: str | None = Field(
        default=None,
        max_length=200_000,
        description="The whole plan in Markdown. Left out, a new plan starts from its headings. "
        "The block with the waves is added if it has none",
    )
    title: str | None = Field(default=None, max_length=200)
    language: Literal["en", "es"] = "en"
    space: str | None = Field(
        default=None, description="Of a new one; the space with the project's pages if left out"
    )
    owner: str | None = Field(default=None, description="Handle of the person it belongs to")
    note: str | None = Field(default=None, max_length=500, description="What changed, and why")
    send: bool = Field(default=False, description="Send it to To approve")


class PlanPageIn(Input):
    node_id: uuid.UUID


class PlanValidateIn(Input):
    note: str | None = Field(default=None, max_length=500)


class PlanPromptOut(Output):
    prompt: str


async def _names(db: Db, versions: list[FolioVersion]) -> dict[uuid.UUID, str]:
    ids = {i for v in versions for i in (v.author_id, v.approved_by) if i}
    found = [await db.get(User, i) for i in ids]
    return {u.id: u.display_name for u in found if u}


def _version(v: FolioVersion, names: dict[uuid.UUID, str]) -> PlanVersionOut:
    return PlanVersionOut(
        number=v.number,
        by=names.get(v.approved_by or v.author_id, ""),
        author=names.get(v.author_id, ""),
        note=v.change_note,
        at=v.created_at,
        validated=milestone_plans.is_validated(v),
    )


async def _out(db: Db, user: User, plan: Plan) -> MilestonePlanOut:
    names = await _names(db, plan.history)
    current, draft, waiting = plan.validated, plan.draft, plan.waiting
    state: Literal["none", "hidden", "draft", "validated"] = "draft"
    if plan.node is None:
        state = "hidden" if plan.hidden else "none"
    elif current:
        state = "validated"
    text = None
    if draft:
        writer = await db.get(User, draft.updated_by) if draft.updated_by else None
        text = (draft.content_json, writer, draft.updated_at)
    elif waiting:
        text = (waiting.content_json, await db.get(User, waiting.submitted_by), waiting.created_at)
    changes: list[versions.BlockChange] = []
    if current and text:
        new = FolioVersion(title=current.title, content_json=text[0], metadata_=current.metadata_)
        changes = versions.diff_versions(current, new).blocks
    return MilestonePlanOut(
        project=plan.milestone.project,
        milestone=plan.milestone.name,
        state=state,
        page=_ref(plan.node) if plan.node else None,
        url=page_path(plan.node) if plan.node else None,
        validated=PlanTextOut(
            content_json=current.content_json,
            content_md=current.content_md,
            by=names.get(current.author_id),
            at=current.created_at,
            note=current.change_note,
        )
        if current
        else None,
        validated_version=_version(current, names) if current else None,
        draft=PlanTextOut(
            content_json=text[0],
            content_md=convert.to_markdown(text[0]),
            by=text[1].display_name if text[1] else None,
            at=text[2],
            note=waiting.change_note if waiting and waiting.content_json == text[0] else None,
        )
        if text
        else None,
        changes=[BlockChangeOut(op=c.op, block=c.block) for c in changes],
        submission_id=waiting.id if waiting else None,
        can_write=plan.can_write and not plan.hidden,
        can_validate=milestone_plans.may_validate(user, plan),
        history=[_version(v, names) for v in plan.history],
    )


@router.get("", response_model=MilestonePlanOut)
async def get_milestone_plan(
    project: str, milestone: str, principal: CurrentPrincipal, db: Db
) -> MilestonePlanOut:
    """Its text, whether a person validated it and what changed since."""
    return await _out(
        db, principal.user, await milestone_plans.get(db, principal.user, project, milestone)
    )


@router.put("", response_model=MilestonePlanOut)
async def put_milestone_plan(
    project: str, milestone: str, body: MilestonePlanIn, principal: CurrentPrincipal, db: Db
) -> MilestonePlanOut:
    """Write its draft. The version a person validated stays until they validate this one."""
    data = milestone_plans.Written(**body.model_dump(exclude={"send"}))
    plan = await milestone_plans.write(db, principal.user, project, milestone, data, send=body.send)
    return await _out(db, principal.user, plan)


@router.put("/page", response_model=MilestonePlanOut)
async def use_page_as_plan(
    project: str, milestone: str, body: PlanPageIn, principal: CurrentPrincipal, db: Db
) -> MilestonePlanOut:
    """A page that already exists becomes the plan."""
    plan = await milestone_plans.use_page(db, principal.user, project, milestone, body.node_id)
    return await _out(db, principal.user, plan)


@router.delete("/page", status_code=204)
async def untie_plan_page(
    project: str, milestone: str, principal: CurrentPrincipal, db: Db
) -> Response:
    """The milestone goes without a plan. The page stays in Docs."""
    await milestone_plans.untie(db, principal.user, project, milestone)
    return Response(status_code=204)


@router.post("/validate", response_model=MilestonePlanOut)
async def validate_milestone_plan(
    project: str, milestone: str, body: PlanValidateIn, principal: CurrentPrincipal, db: Db
) -> MilestonePlanOut:
    """What is written becomes the version that counts. A person does it in the app: with a
    token it answers 403 `validate_in_app`."""
    plan = await milestone_plans.validate(db, principal.user, project, milestone, note=body.note)
    return await _out(db, principal.user, plan)


@router.get("/prompt", response_model=PlanPromptOut)
async def get_milestone_plan_prompt(
    project: str,
    milestone: str,
    principal: CurrentPrincipal,
    db: Db,
    language: Literal["en", "es"] = Query(default="en"),
) -> PlanPromptOut:
    """The validated plan as a prompt for your Claude or Codex, with the tickets left. 409
    `plan_not_validated` if no person has validated one."""
    plan = await milestone_plans.get(db, principal.user, project, milestone)
    version = plan.validated
    if version is None:
        raise Conflict(
            f"Nobody has validated a plan of {plan.milestone.name} yet. A person does it in the "
            "Plan tab of the milestone, or in To approve.",
            code="plan_not_validated",
        )
    waves = await docket.milestone_waves(db, plan.milestone, principal.user)
    return PlanPromptOut(
        prompt=plan_prompt.build(
            plan.milestone,
            waves,
            who=_version(version, await _names(db, [version])).by,
            at=version.created_at,
            version=version.number,
            language=language,
        )
    )
