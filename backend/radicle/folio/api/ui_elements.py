"""The catalog of UI elements over REST (RAD-193, ADR 0068)."""

import uuid
from typing import Literal

from fastapi import APIRouter, Depends, Query
from pydantic import Field

from radicle.folio.api.spaces import NodeRef, _ref
from radicle.folio.db.models import FolioNode
from radicle.folio.services import nodes, spaces, ui_elements
from radicle.folio.services.ui_element_doc import Token
from radicle.platform import authz
from radicle.platform.api.deps import CurrentPrincipal, Db, HumanUser
from radicle.platform.api.schemas import Input, Output, UtcDatetime


async def reads_docs(principal: CurrentPrincipal, db: Db) -> None:
    (await authz.authorize(db, principal.user, "folio", "folio.read")).raise_if_denied()


router = APIRouter(tags=["folio"], dependencies=[Depends(reads_docs)])

Category = Literal["actions", "containers", "forms", "data", "messages", "navigation", "tokens"]


class UiPreviewOut(Output):
    format: Literal["svg", "html"]
    code: str = Field(description="Shown in the Visual block's sandbox, in light and dark")
    description: str


class UiCodeOut(Output):
    language: str
    code: str


class UiTokenOut(Output):
    name: str
    light: str
    dark: str


class UiElementOut(Output):
    node: NodeRef
    space: str
    category: Category | Literal["other"]
    description: str
    language: str
    version: int
    updated_at: UtcDatetime
    preview: UiPreviewOut | None
    states: list[str] = Field(description="What the preview draws besides its normal state")
    code: list[UiCodeOut]
    variants: list[str]
    use: list[str] = Field(description="When to use it")
    avoid: list[str] = Field(description="When not to")
    tokens: list[UiTokenOut]
    notes: dict[str, object] | None = Field(description="The rest of the page (TipTap)")

    @classmethod
    def build(cls, entry: ui_elements.Entry) -> "UiElementOut":
        e = entry.element
        return cls(
            node=_ref(entry.node),
            space=entry.space,
            category=entry.category,
            description=str(entry.metadata.get("description") or ""),
            language=str(entry.metadata.get("language") or ""),
            version=entry.version,
            updated_at=entry.node.updated_at,
            preview=UiPreviewOut(**vars(e.preview)) if e.preview else None,
            states=e.states,
            code=[UiCodeOut(**vars(c)) for c in e.code],
            variants=e.variants,
            use=e.use,
            avoid=e.avoid,
            tokens=[UiTokenOut(**vars(t)) for t in e.tokens],
            notes={"type": "doc", "content": e.rest} if e.rest else None,
        )


class CategoryCount(Output):
    value: Category | Literal["other"]
    count: int


class UiCatalogOut(Output):
    items: list[UiElementOut]
    total: int
    categories: list[CategoryCount] = Field(description="Before filtering by category")


class TokenIn(Input):
    name: str = Field(min_length=1, max_length=100)
    light: str = Field(default="", max_length=200)
    dark: str = Field(default="", max_length=200)


Lines = list[str]


class UiElementPatch(Input):
    """The sections to change; what is left out stays as it was written."""

    title: str | None = Field(default=None, min_length=1, max_length=200)
    description: str | None = Field(default=None, max_length=400)
    category: Category | None = None
    language: Literal["es", "en"] | None = None
    owner: str | None = Field(default=None, description="Handle of the person it belongs to")
    preview: str | None = Field(
        default=None,
        description='HTML or SVG for the sandbox, with var(--rdc-*) colors. [data-state="hover"] '
        "in its CSS adds that state",
    )
    code: str | None = Field(default=None, max_length=50_000, description="What people copy")
    code_language: str | None = Field(default=None, max_length=30)
    variants: Lines | None = Field(default=None, max_length=50)
    use: Lines | None = Field(default=None, max_length=50, description="When to use it")
    avoid: Lines | None = Field(default=None, max_length=50, description="When not to")
    tokens: list[TokenIn] | None = Field(default=None, max_length=100)

    def data(self) -> ui_elements.ElementData:
        fields = self.model_dump(exclude={"tokens"})
        tokens = None if self.tokens is None else [Token(**t.model_dump()) for t in self.tokens]
        return ui_elements.ElementData(**fields, tokens=tokens)


class UiElementIn(UiElementPatch):
    title: str = Field(min_length=1, max_length=200)


class UiElementDraftOut(Output):
    node: NodeRef
    missing: list[str] = Field(description="Metadata and sections it still needs to be published")


async def _draft(db: Db, node: FolioNode) -> UiElementDraftOut:
    return UiElementDraftOut(node=_ref(node), missing=await ui_elements.missing(db, node))


@router.get("/ui-elements", response_model=UiCatalogOut)
async def list_ui_elements(
    principal: CurrentPrincipal,
    db: Db,
    space: str | None = Query(default=None, description="Space key; all you can read if not"),
    category: Category | Literal["other"] | None = None,
    q: str | None = Query(default=None, max_length=200, description="In its name, uses or tokens"),
) -> UiCatalogOut:
    """The published UI elements you can read, with their preview, code and when to use them."""
    found = await ui_elements.catalog(db, principal.user, space=space, category=category, q=q)
    return UiCatalogOut(
        items=[UiElementOut.build(e) for e in found.items],
        total=found.total,
        categories=[CategoryCount(value=c, count=n) for c, n in found.categories],
    )


@router.get("/ui-elements/{ref}", response_model=UiElementOut)
async def get_ui_element(
    ref: str, principal: CurrentPrincipal, db: Db, space: str | None = None
) -> UiElementOut:
    """One element, by its name (`button`) or its page id."""
    return UiElementOut.build(await ui_elements.get(db, principal.user, ref, space))


@router.post("/spaces/{key}/ui-elements", response_model=UiElementDraftOut, status_code=201)
async def create_ui_element(
    key: str, body: UiElementIn, principal: CurrentPrincipal, db: Db
) -> UiElementDraftOut:
    """A new element as a draft page of the space, to finish in the editor or publish."""
    space = await spaces.get_space(db, principal.user, key)
    return await _draft(db, await ui_elements.create(db, principal.user, space, body.data()))


@router.patch("/nodes/{node_id}/ui-element", response_model=UiElementDraftOut)
async def update_ui_element(
    node_id: uuid.UUID, body: UiElementPatch, principal: CurrentPrincipal, db: Db
) -> UiElementDraftOut:
    """Changes only the sections you send, in the element's draft."""
    node = await nodes.get_node(db, principal.user, node_id)
    return await _draft(db, await ui_elements.update(db, principal.user, node, body.data()))


class StarterIn(Input):
    language: Literal["es", "en"] = "en"


@router.post("/spaces/{key}/ui-elements/starter", response_model=list[NodeRef], status_code=201)
async def add_starter_ui_elements(
    key: str, body: StarterIn, user: HumanUser, db: Db
) -> list[NodeRef]:
    """Publishes Radicle's own elements in the space, as an example to change."""
    space = await spaces.get_space(db, user, key)
    return [_ref(n) for n in await ui_elements.add_starter(db, user, space, body.language)]
