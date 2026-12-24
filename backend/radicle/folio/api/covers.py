"""Covers over REST (RAD-186, ADR 0060): the catalog, Unsplash search, and the shapes spaces
and pages use."""

import uuid
from collections.abc import Callable
from typing import Literal

from fastapi import APIRouter, Query
from pydantic import Field

from radicle.folio.services import covers
from radicle.platform import authz
from radicle.platform.api.deps import CurrentPrincipal, Db
from radicle.platform.api.schemas import Input, Output
from radicle.platform.services import unsplash

router = APIRouter(tags=["folio"])


class CoverCreditOut(Output):
    """Unsplash's guidelines: name the photographer and Unsplash, each with its link."""

    author: str
    author_url: str = Field(description="The photographer's profile on Unsplash")
    photo_url: str = Field(description="The photo's page on Unsplash")
    source_url: str = Field(description="Unsplash itself")


class CoverOut(Output):
    kind: Literal["preset", "image", "unsplash"]
    preset: str | None = Field(description="A catalog key, e.g. gradient-lime")
    url: str | None = Field(
        description="The image to show: uploaded, or hotlinked from Unsplash (ADR 0060)"
    )
    color: str | None = Field(description="Unsplash's average color, while the photo loads")
    description: str | None = Field(description="What the Unsplash photo shows")
    credit: CoverCreditOut | None = Field(description="Show it with every Unsplash photo")


class CoverIn(Input):
    preset: str | None = Field(default=None, description="A key from GET /folio/covers")
    asset_id: uuid.UUID | None = Field(
        default=None, description="An image uploaded to this page, or to the space for its cover"
    )
    unsplash_id: str | None = Field(
        default=None, description="A photo id from GET /folio/covers/unsplash"
    )

    def choice(self) -> covers.Choice:
        return covers.Choice(self.preset, self.asset_id, self.unsplash_id)


def asset_path(asset_id: uuid.UUID) -> str:
    return f"/api/v1/folio/assets/{asset_id}"


def cover_out(
    owner: covers.HasCover, asset_url: Callable[[uuid.UUID], str] = asset_path
) -> CoverOut | None:
    found = covers.view(owner)
    if found is None:
        return None
    if found.kind == "unsplash" and found.photo is not None:
        p = found.photo
        return CoverOut(
            kind="unsplash",
            preset=None,
            url=p.get("url"),
            color=p.get("color"),
            description=p.get("description"),
            credit=CoverCreditOut(
                author=p.get("author", ""),
                author_url=p.get("author_url", ""),
                photo_url=p.get("photo_url", ""),
                source_url=p.get("source_url", ""),
            ),
        )
    return CoverOut(
        kind="image" if found.kind == "image" else "preset",
        preset=found.preset,
        url=asset_url(found.asset_id) if found.asset_id else None,
        color=None,
        description=None,
        credit=None,
    )


class CoverPresetOut(Output):
    key: str
    kind: covers.PresetKind


class CoverOptionsOut(Output):
    presets: list[CoverPresetOut] = Field(description="What `cover.preset` accepts")
    unsplash: bool = Field(description="An instance admin turned Unsplash on")


class UnsplashPhotoOut(Output):
    id: str = Field(description="Send it as `cover.unsplash_id`")
    description: str
    thumb_url: str = Field(description="Hotlinked from Unsplash, for the picker")
    color: str | None
    author: str
    author_url: str


class UnsplashResultsOut(Output):
    items: list[UnsplashPhotoOut]


@router.get("/covers", response_model=CoverOptionsOut)
async def cover_options(principal: CurrentPrincipal, db: Db) -> CoverOptionsOut:
    """The covers a space or a page can pick from the catalog."""
    (await authz.authorize(db, principal.user, "folio", "folio.read")).raise_if_denied()
    return CoverOptionsOut(
        presets=[
            CoverPresetOut(key=f"{kind}-{key}", kind=kind)
            for kind, keys in covers.CATALOG.items()
            for key in keys
        ],
        unsplash=(await unsplash.load(db)).enabled,
    )


@router.get("/covers/unsplash", response_model=UnsplashResultsOut)
async def search_unsplash(
    principal: CurrentPrincipal,
    db: Db,
    q: str = Query(description="What to look for, e.g. mountains"),
    page: int = Query(default=1, ge=1, le=50),
) -> UnsplashResultsOut:
    """Landscape photos from Unsplash for a cover (Docs creators and admins). 409 while
    Unsplash is off."""
    (await authz.authorize(db, principal.user, "folio", "folio.create")).raise_if_denied()
    photos = await unsplash.search(db, q, page)
    return UnsplashResultsOut(
        items=[
            UnsplashPhotoOut(
                id=p.id,
                description=p.description,
                thumb_url=p.thumb_url,
                color=p.color,
                author=p.author,
                author_url=p.author_url,
            )
            for p in photos
        ]
    )
