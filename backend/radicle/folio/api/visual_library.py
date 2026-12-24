"""Finding visuals and saving one on its own, over REST (RAD-204, ADR 0076)."""

import re
import uuid
from typing import Annotated, Any, Literal

from fastapi import APIRouter, Depends, File, Form, Query, UploadFile
from pydantic import Field

from radicle.folio.api.assets import read_limited
from radicle.folio.api.spaces import NodeRef, _ref
from radicle.folio.api.ui_elements import reads_docs
from radicle.folio.services import assets, spaces, visual_pages, visual_search
from radicle.platform.api.deps import CurrentPrincipal, Db
from radicle.platform.api.schemas import Output, UtcDatetime
from radicle.platform.errors import ValidationFailed

router = APIRouter(tags=["folio"], dependencies=[Depends(reads_docs)])

VisualKind = Literal["diagram", "image", "chart", "interactive"]


class FoundVisualOut(Output):
    id: str = Field(description="Send it to GET /visuals/{id}; it changes when the visual does")
    kind: VisualKind
    title: str
    description: str
    tags: list[str]
    project: str | None = Field(description="Docket project key")
    space: str
    page_id: uuid.UUID
    page: str = Field(description="Title of the page it is in")
    url: str = Field(description="The page, at its section")
    author: str | None = Field(description="Handle of who wrote that version")
    published_at: UtcDatetime | None
    status: Literal["draft", "published", "in_review", "verified", "outdated"]
    similarity: float | None = Field(
        description="To the question, up to 1; null without a search model"
    )
    block: dict[str, Any] | None = Field(
        description="What to draw (TipTap); null in a list when it is over 64 KB"
    )
    thumbnail: str | None = Field(description="With thumbnail=true, an uploaded image as data:")

    @classmethod
    def build(
        cls, hit: visual_search.Hit, block: dict[str, Any] | None, thumbnail: str | None = None
    ) -> "FoundVisualOut":
        meta, visual = hit.chunk.metadata_, hit.visual
        return cls(
            id=hit.id,
            kind=visual["kind"],
            title=meta["title"],
            description=meta["description"],
            tags=visual["tags"],
            project=meta.get("project"),
            space=meta["space"],
            page_id=hit.chunk.node_id,
            page=visual["page"],
            url=meta["url"],
            author=meta.get("author"),
            published_at=hit.published_at,
            status=meta.get("status", "published"),
            similarity=hit.similarity,
            block=block,
            thumbnail=thumbnail,
        )


class VisualKindCount(Output):
    value: VisualKind
    count: int


class VisualsOut(Output):
    items: list[FoundVisualOut]
    kinds: list[VisualKindCount] = Field(description="How many of each, before that filter")


@router.get("/visuals", response_model=VisualsOut)
async def find_visuals(
    principal: CurrentPrincipal,
    db: Db,
    q: str = Query(default="", max_length=500, description="What it shows; the newest if empty"),
    space: str | None = Query(default=None, description="Space key"),
    project: str | None = Query(default=None, description="Docket project key, e.g. PA"),
    kind: VisualKind | None = None,
    tag: str | None = None,
    limit: int = Query(default=24, ge=1, le=100),
) -> VisualsOut:
    """The diagrams, images, charts and SVGs of the pages you can see that are most like what
    you ask for, by meaning and by words."""
    filters = visual_search.Filters(space=space, project=project, kind=kind, tag=tag)
    found = await visual_search.find(db, principal.user, q=q, filters=filters, limit=limit)
    return VisualsOut(
        items=[FoundVisualOut.build(h, h.light_block) for h in found.items],
        kinds=[VisualKindCount(value=k, count=n) for k, n in found.kinds],
    )


@router.get("/visuals/{ref}", response_model=FoundVisualOut)
async def get_visual(
    ref: str,
    principal: CurrentPrincipal,
    db: Db,
    thumbnail: bool = Query(default=False, description="Also an uploaded image, small"),
) -> FoundVisualOut:
    """One visual with its source, to draw it or to use it in another page."""
    hit = await visual_search.get(db, principal.user, ref)
    small = await visual_search.thumbnail(db, hit) if thumbnail else None
    return FoundVisualOut.build(hit, hit.visual["block"], small)


class SavedVisualOut(Output):
    node: NodeRef = Field(description="The page it lives in")
    published: bool = Field(description="False when an agent sent it: a Docs admin approves it")


@router.post("/spaces/{key}/visuals", response_model=SavedVisualOut, status_code=201)
async def save_visual(
    key: str,
    principal: CurrentPrincipal,
    db: Db,
    title: Annotated[str, Form(min_length=1, max_length=200)],
    description: Annotated[
        str, Form(description="What it shows and what for: 40 to 400 characters")
    ],
    file: Annotated[UploadFile | None, File(description="SVG, HTML or an image")] = None,
    code: Annotated[
        str | None, Form(description="Or its source: SVG, HTML, or a ```mermaid or ```chart block")
    ] = None,
    kind: Annotated[VisualKind | None, Form(description="What it is, if not its format")] = None,
    tags: Annotated[str, Form(description="Separated by commas")] = "",
    project: Annotated[str | None, Form(description="Docket project key")] = None,
    language: Annotated[str | None, Form(description="A key of languages")] = None,
    owner: Annotated[str | None, Form(description="Handle of a person; you if not")] = None,
) -> SavedVisualOut:
    """Keep a visual on its own page of the space, ready to be found. The author and the date
    are filled in."""
    if (file is None) == (not code):
        raise ValidationFailed(
            "Send the visual as a file or as code, one of them.",
            errors=[{"field": "file", "message": "required"}],
        )
    space = await spaces.get_space(db, principal.user, key)
    data = visual_pages.VisualData(
        title=title.strip(),
        description=description.strip(),
        tags=[t.strip().lstrip("#").lower() for t in re.split(r"[,\n]", tags) if t.strip()],
        kind=kind,
        project=(project or "").strip().upper() or None,
        language=language,
        owner=owner,
    )
    raw = await read_limited(file, assets.max_bytes()) if file else (code or "").encode()
    name = (file.filename if file else None) or "visual"
    node, published = await visual_pages.create(db, principal.user, space, data, raw, name)
    return SavedVisualOut(node=_ref(node), published=published)
