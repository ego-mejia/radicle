"""Covers of a space's home and of each page (RAD-186, ADR 0060): a solid color, a gradient
or a bundled image from the catalog, or an image uploaded here.

A preset lives in `cover` (jsonb); an uploaded image in `cover_asset_id`. Choosing one
clears the other, and choosing nothing removes the cover."""

import uuid
from collections.abc import Callable
from dataclasses import dataclass
from typing import Literal

from sqlalchemy.ext.asyncio import AsyncSession

from radicle.folio.db.models import FolioAsset, FolioNode, FolioSpace
from radicle.folio.services import access
from radicle.platform.db.models import User, utcnow
from radicle.platform.errors import ValidationFailed
from radicle.platform.services import images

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


@dataclass(frozen=True)
class Choice:
    """At most one of them; none removes the cover."""

    preset: str | None = None
    asset_id: uuid.UUID | None = None


@dataclass(frozen=True)
class Cover:
    kind: str  # preset or image
    preset: str | None = None
    asset_id: uuid.UUID | None = None


def view(owner: Owner) -> Cover | None:
    if owner.cover_asset_id is not None:
        return Cover("image", asset_id=owner.cover_asset_id)
    preset = (owner.cover or {}).get("preset")
    if preset in PRESETS:
        return Cover("preset", preset=preset)
    return None


def _invalid(field: str, message: str) -> ValidationFailed:
    return ValidationFailed(message, errors=[{"field": field, "message": "invalid"}])


async def _apply(
    db: AsyncSession, owner: Owner, choice: Choice, uploaded_here: Callable[[FolioAsset], bool]
) -> None:
    if choice.preset is not None and choice.asset_id is not None:
        raise _invalid("cover", "Choose one cover: a preset or an uploaded image, not both.")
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
    owner.cover_asset_id = asset.id if asset else None
    owner.cover = {"preset": choice.preset} if choice.preset else None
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
