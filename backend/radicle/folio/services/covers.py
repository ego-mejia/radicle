"""Covers of a space's home and of each page (RAD-186, ADR 0060): a solid color, a gradient
or a bundled image from the catalog, an image uploaded here, or an Unsplash photo.

A preset or a photo lives in `cover` (jsonb); an uploaded image in `cover_asset_id`.
Choosing one clears the other, and choosing nothing removes the cover."""

import uuid
from collections.abc import Callable
from dataclasses import dataclass
from typing import Any, Literal, Protocol

from sqlalchemy.ext.asyncio import AsyncSession

from radicle.folio.db.models import FolioAsset, FolioNode, FolioSpace
from radicle.folio.services import access
from radicle.platform.db.models import User, utcnow
from radicle.platform.errors import ValidationFailed
from radicle.platform.services import images, unsplash

# The frontend draws each key (src/features/folio/covers): colors and gradients from the
# theme's palette, and the gallery's images as SVG in the repo, no stock photos.
PresetKind = Literal["color", "gradient", "gallery"]
CATALOG: dict[PresetKind, tuple[str, ...]] = {
    "color": ("ink", "lime", "moss", "teal", "blue", "violet", "magenta", "orange"),
    "gradient": ("lime", "sea", "grape", "dusk", "forest", "night", "dawn", "ember"),
    "gallery": ("hills", "sea", "sunset", "stripes", "night", "leaves"),
}
PRESETS: tuple[str, ...] = tuple(f"{kind}-{key}" for kind, keys in CATALOG.items() for key in keys)

Owner = FolioSpace | FolioNode


class HasCover(Protocol):
    """A space or a page, or what is read from one (a home card)."""

    @property
    def cover_asset_id(self) -> uuid.UUID | None: ...

    @property
    def cover(self) -> dict[str, Any] | None: ...


@dataclass(frozen=True)
class Choice:
    """At most one of them; none removes the cover."""

    preset: str | None = None
    asset_id: uuid.UUID | None = None
    unsplash_id: str | None = None


@dataclass(frozen=True)
class Cover:
    kind: str  # preset, image or unsplash
    preset: str | None = None
    asset_id: uuid.UUID | None = None
    # An Unsplash photo as `unsplash.Photo.stored()` keeps it: url, color and the credit.
    photo: dict[str, Any] | None = None


def view(owner: HasCover) -> Cover | None:
    if owner.cover_asset_id is not None:
        return Cover("image", asset_id=owner.cover_asset_id)
    saved = owner.cover or {}
    if saved.get("preset") in PRESETS:
        return Cover("preset", preset=saved["preset"])
    if isinstance(saved.get("unsplash"), dict):
        return Cover("unsplash", photo=saved["unsplash"])
    return None


def _invalid(field: str, message: str) -> ValidationFailed:
    return ValidationFailed(message, errors=[{"field": field, "message": "invalid"}])


async def _apply(
    db: AsyncSession, owner: Owner, choice: Choice, uploaded_here: Callable[[FolioAsset], bool]
) -> None:
    if sum(x is not None for x in (choice.preset, choice.asset_id, choice.unsplash_id)) > 1:
        raise _invalid(
            "cover", "Choose one cover: a preset, an uploaded image or an Unsplash photo."
        )
    if choice.preset is not None and choice.preset not in PRESETS:
        raise _invalid(
            "preset",
            f"Unknown cover '{choice.preset}'. GET /api/v1/folio/covers lists them, "
            "e.g. gradient-lime.",
        )
    asset = await db.get(FolioAsset, choice.asset_id) if choice.asset_id else None
    if choice.asset_id is not None and (asset is None or not uploaded_here(asset)):
        raise _invalid(
            "asset_id", "That image is not uploaded here. Upload it first, then choose it."
        )
    if asset is not None and not images.is_image(asset.mime_type):
        raise _invalid("asset_id", "A cover must be a PNG, JPEG, WebP or GIF image.")
    saved: dict[str, Any] | None = {"preset": choice.preset} if choice.preset else None
    if choice.unsplash_id is not None:
        saved = {"unsplash": (await unsplash.pick(db, choice.unsplash_id)).stored()}
    owner.cover_asset_id, owner.cover = (asset.id if asset else None), saved
    owner.updated_at = utcnow()
    await db.flush()


async def set_space_cover(
    db: AsyncSession, user: User, space: FolioSpace, choice: Choice
) -> FolioSpace:
    """The space admins choose it; it shows on the space's Start here card."""
    await access.require_admin(db, user, space)
    await _apply(db, space, choice, lambda a: a.space_id == space.id and a.node_id is None)
    return space


async def set_node_cover(
    db: AsyncSession, user: User, node: FolioNode, choice: Choice
) -> FolioNode:
    """Whoever edits the page chooses it, from the catalog or the page's own images."""
    await access.require_edit(db, user, node)
    await _apply(db, node, choice, lambda a: a.node_id == node.id)
    return node
