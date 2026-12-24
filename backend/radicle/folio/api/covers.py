"""Covers over REST (RAD-186, ADR 0060): the catalog, and the shapes spaces and pages use."""

import uuid
from collections.abc import Callable
from typing import Literal

from fastapi import APIRouter
from pydantic import Field

from radicle.folio.services import covers
from radicle.platform import authz
from radicle.platform.api.deps import CurrentPrincipal, Db
from radicle.platform.api.schemas import Input, Output

router = APIRouter(tags=["folio"])


class CoverOut(Output):
    kind: Literal["preset", "image"]
    preset: str | None = Field(description="A catalog key, e.g. gradient-lime")
    url: str | None = Field(description="The uploaded image to show")


class CoverIn(Input):
    preset: str | None = Field(default=None, description="A key from GET /folio/covers")
    asset_id: uuid.UUID | None = Field(
        default=None, description="An image uploaded to this page, or to the space for its cover"
    )

    def choice(self) -> covers.Choice:
        return covers.Choice(preset=self.preset, asset_id=self.asset_id)


def asset_path(asset_id: uuid.UUID) -> str:
    return f"/api/v1/folio/assets/{asset_id}"


def cover_out(
    owner: covers.Owner, asset_url: Callable[[uuid.UUID], str] = asset_path
) -> CoverOut | None:
    found = covers.view(owner)
    if found is None:
        return None
    return CoverOut(
        kind="image" if found.kind == "image" else "preset",
        preset=found.preset,
        url=asset_url(found.asset_id) if found.asset_id else None,
    )


class CoverPresetOut(Output):
    key: str
    kind: covers.PresetKind


class CoverOptionsOut(Output):
    presets: list[CoverPresetOut] = Field(description="What `cover.preset` accepts")


@router.get("/covers", response_model=CoverOptionsOut)
async def cover_options(principal: CurrentPrincipal, db: Db) -> CoverOptionsOut:
    """The covers a space or a page can pick from the catalog."""
    (await authz.authorize(db, principal.user, "folio", "folio.read")).raise_if_denied()
    return CoverOptionsOut(
        presets=[
            CoverPresetOut(key=f"{kind}-{key}", kind=kind)
            for kind, keys in covers.CATALOG.items()
            for key in keys
        ]
    )
