"""Writing UI elements over REST (RAD-193, ADR 0068)."""

import uuid
from typing import Literal

from fastapi import APIRouter, Depends
from pydantic import Field

from radicle.folio.api.spaces import NodeRef, _ref
from radicle.folio.db.models import FolioNode
from radicle.folio.services import nodes, spaces, ui_elements
from radicle.folio.services.ui_element_doc import Token
from radicle.platform import authz
from radicle.platform.api.deps import CurrentPrincipal, Db
from radicle.platform.api.schemas import Input, Output


async def reads_docs(principal: CurrentPrincipal, db: Db) -> None:
    (await authz.authorize(db, principal.user, "folio", "folio.read")).raise_if_denied()


router = APIRouter(tags=["folio"], dependencies=[Depends(reads_docs)])

Category = Literal["actions", "containers", "forms", "data", "messages", "navigation", "tokens"]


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
