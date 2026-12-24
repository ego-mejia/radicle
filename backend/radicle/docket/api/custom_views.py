"""Custom views (RAD-178, ADR 0075): put together in a chat with the blocks of the UI kit,
saved, shared, and always with the data of whoever opens them."""

import uuid
from typing import Annotated, Any, Literal

from fastapi import APIRouter, Query, Response

from radicle.docket.api.planning_table import person_out, today_in
from radicle.docket.api.schemas.custom_views import (
    ComposedViewOut,
    ComposeIn,
    CustomViewOut,
    CustomViewPatch,
    CustomViewShareOut,
    CustomViewSharesIn,
    CustomViewsOut,
    CustomViewSummary,
    ViewRange,
    ViewSpecOut,
    ViewSpecsOut,
)
from radicle.docket.api.schemas.view_gallery import ProjectBlockOut, ProjectBlocksOut
from radicle.docket.db.models import CustomView, User
from radicle.docket.services import custom_views, view_gallery, view_render, view_spec
from radicle.docket.services.view_render import Opened
from radicle.platform.api.deps import AppSettings, CurrentPrincipal, Db
from radicle.platform.config import Settings
from radicle.platform.services import view_blocks

router = APIRouter(tags=["custom-views"])
Lang = Annotated[Literal["en", "es"], Query(description="Language of its titles and dates")]
RangeQuery = Annotated[ViewRange | None, Query(description="Default: the one it was saved with")]


def _opened(user: User, settings: Settings, range: ViewRange, lang: Literal["en", "es"]) -> Opened:
    return Opened(user, range, today_in(settings), settings.timezone, lang)


def _shares(view: CustomView) -> list[CustomViewShareOut]:
    out = []
    for s in view.shares:
        if s.user:
            label = s.user.display_name
            out.append(CustomViewShareOut(kind="user", name=s.user.handle, label=label))
        elif s.project:
            out.append(CustomViewShareOut(kind="project", name=s.project.key, label=s.project.name))
    return sorted(out, key=lambda s: (s.kind, s.label.lower()))


def _summary(view: CustomView, user: User) -> CustomViewSummary:
    mine = view.owner_id == user.id
    return CustomViewSummary(
        id=view.id,
        title=view.title,
        description=view.description,
        owner=person_out(view.owner),
        mine=mine,
        range=view.range,
        block_types=[b["type"] for b in view.blocks],
        shared_with=_shares(view) if mine else [],
        updated_at=view.updated_at,
    )


def _composed(o: Opened, d: custom_views.Draft, blocks: list[dict[str, Any]]) -> dict[str, Any]:
    return {
        "title": d.title,
        "description": d.description,
        "range": o.range,
        "subtitle": o.subtitle(),
        "query": d.query,
        "spec": view_spec.dump(d.blocks),
        "blocks": blocks,
    }


@router.get("/view-specs", response_model=ViewSpecsOut, response_model_by_alias=True)
async def list_view_specs(_: CurrentPrincipal) -> ViewSpecsOut:
    """The blocks a custom view is made of and what each one takes. They are the UI kit's, but
    the ones with figures say what to ask for instead of carrying the numbers."""
    return ViewSpecsOut(items=[ViewSpecOut.model_validate(s) for s in view_spec.catalog()])


@router.get(
    "/projects/{key}/view-blocks", response_model=ProjectBlocksOut, response_model_by_alias=True
)
async def list_project_view_blocks(
    key: str,
    principal: CurrentPrincipal,
    db: Db,
    settings: AppSettings,
    group: Annotated[str | None, Query(description="Only this group")] = None,
    block: Annotated[str | None, Query(description="Only this block")] = None,
    lang: Lang = "en",
) -> ProjectBlocksOut:
    """The UI kit drawn with the data of a project that you can see: each block with the MCP
    tool that draws it in the chat and a prompt to ask your agent for it."""
    o = _opened(principal.user, settings, "week", lang)
    found = await view_gallery.gallery(db, o, key, group, block)
    items = [
        ProjectBlockOut(
            id=s.spec.id,
            group=s.spec.group,
            description=s.spec.description,
            schema=s.spec.model.model_json_schema(),
            example=s.data,
            live=s.live,
            tool=s.tool,
            prompt=s.prompt,
        )
        for s in found
    ]
    return ProjectBlocksOut(project=key.upper(), groups=list(view_blocks.GROUPS), items=items)


@router.post("/views/compose", response_model=ComposedViewOut)
async def compose_view(
    body: ComposeIn, principal: CurrentPrincipal, db: Db, settings: AppSettings, lang: Lang = "en"
) -> ComposedViewOut:
    """A view with your data, without saving it. A block or a property that doesn't exist says
    which ones do."""
    d = custom_views.draft(body.title, body.blocks, body.range, body.query, body.description)
    o = _opened(principal.user, settings, body.range, lang)
    return ComposedViewOut(**_composed(o, d, await custom_views.show(db, o, d)))


@router.get("/views", response_model=CustomViewsOut)
async def list_custom_views(principal: CurrentPrincipal, db: Db) -> CustomViewsOut:
    """The views you saved and the ones shared with you."""
    found = await custom_views.list_views(db, principal.user)
    return CustomViewsOut(items=[_summary(v, principal.user) for v in found])


async def _open(
    db: Db, user: User, settings: Settings, view: CustomView, range: ViewRange | None, lang: Any
) -> CustomViewOut:
    d = custom_views.saved(view)
    o = _opened(user, settings, range or d.range, lang)
    blocks = await view_render.render(db, o, d.query, d.blocks)
    return CustomViewOut(view=_summary(view, user), **_composed(o, d, blocks))


@router.post("/views", response_model=CustomViewOut, status_code=201)
async def save_custom_view(
    body: ComposeIn, principal: CurrentPrincipal, db: Db, settings: AppSettings, lang: Lang = "en"
) -> CustomViewOut:
    """Save it with a title. Nobody else sees it until you share it."""
    d = custom_views.draft(body.title, body.blocks, body.range, body.query, body.description)
    o = _opened(principal.user, settings, body.range, lang)
    view = await custom_views.create(db, o, d)
    return await _open(db, principal.user, settings, view, None, lang)


@router.get("/views/{view_id}", response_model=CustomViewOut)
async def get_custom_view(
    view_id: uuid.UUID,
    principal: CurrentPrincipal,
    db: Db,
    settings: AppSettings,
    range: RangeQuery = None,
    lang: Lang = "en",
) -> CustomViewOut:
    """A saved view with your data: the same view shows each person their own tickets."""
    view = await custom_views.get(db, principal.user, view_id)
    return await _open(db, principal.user, settings, view, range, lang)


@router.patch("/views/{view_id}", response_model=CustomViewOut)
async def update_custom_view(
    view_id: uuid.UUID,
    body: CustomViewPatch,
    principal: CurrentPrincipal,
    db: Db,
    settings: AppSettings,
    lang: Lang = "en",
) -> CustomViewOut:
    """Its owner changes it; whoever it is shared with sees the change."""
    sent = body.model_dump(exclude_unset=True)
    changes = {k: v for k, v in sent.items() if v is not None or k == "query"}
    o = _opened(principal.user, settings, changes.get("range") or "week", lang)
    view = await custom_views.update(db, o, view_id, changes)
    return await _open(db, principal.user, settings, view, None, lang)


@router.delete("/views/{view_id}", status_code=204)
async def delete_custom_view(view_id: uuid.UUID, principal: CurrentPrincipal, db: Db) -> Response:
    """Its owner deletes it, for everyone."""
    await custom_views.delete(db, principal.user, view_id)
    return Response(status_code=204)


@router.post("/views/{view_id}/copy", response_model=CustomViewSummary, status_code=201)
async def copy_custom_view(
    view_id: uuid.UUID, principal: CurrentPrincipal, db: Db
) -> CustomViewSummary:
    """Your own copy of a view you can open, to change it as you like."""
    return _summary(await custom_views.copy(db, principal.user, view_id), principal.user)


@router.put("/views/{view_id}/shares", response_model=CustomViewSummary)
async def share_custom_view(
    view_id: uuid.UUID, body: CustomViewSharesIn, principal: CurrentPrincipal, db: Db
) -> CustomViewSummary:
    """Say who may open it: people, or everyone in a project of yours. Each one sees it with
    their own data, so it never shows a ticket they can't see."""
    view = await custom_views.share(
        db, principal.user, view_id, people=body.people, projects=body.projects
    )
    return _summary(view, principal.user)
