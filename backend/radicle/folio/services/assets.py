"""Folio assets (Folio 1.2): images, files and video for pages, in the shared storage.
Images are cleaned and shrunk to the chosen size, like Docket's attachments."""

import uuid

from sqlalchemy.ext.asyncio import AsyncSession

from radicle.folio.db.models import FolioAsset, FolioNode, FolioSpace
from radicle.folio.services import access, nodes
from radicle.platform.config import get_settings
from radicle.platform.db.models import User
from radicle.platform.errors import NotFound, ProblemError, ValidationFailed
from radicle.platform.services import images
from radicle.platform.storage import get_storage

FILENAME_MAX = 200
# Shown in the page; everything else downloads (SVG and HTML could run scripts).
INLINE_TYPES = frozenset(
    {*images.IMAGE_TYPES, "application/pdf", "video/mp4", "video/webm", "video/ogg"}
)


class PayloadTooLarge(ProblemError):
    status = 413
    code = "payload_too_large"


def max_bytes() -> int:
    return get_settings().max_upload_mb * 1024 * 1024


def _filename(name: str) -> str:
    clean = name.replace("\\", "/").rsplit("/", 1)[-1].strip() or "file"
    return "".join(ch for ch in clean if ch.isprintable())[:FILENAME_MAX]


def _preset(value: str | None) -> str:
    preset = value or get_settings().image_default_resize
    if preset not in images.PRESETS:
        raise ValidationFailed(
            f"Unknown size '{preset}'. Use: {', '.join(images.PRESETS)}.",
            errors=[{"field": "resize", "message": "invalid"}],
        )
    return preset


def _prepared(data: bytes, resize: str | None) -> tuple[bytes, str, int | None, int | None]:
    """The bytes to keep, their type and, for images, the size after shrinking."""
    limit = max_bytes()
    if len(data) > limit:
        raise PayloadTooLarge(
            f"The file is {len(data) / 1024 / 1024:.1f} MB; "
            f"the limit is {limit // 1024 // 1024} MB."
        )
    if not data:
        raise ValidationFailed("The file is empty.", errors=[{"field": "file", "message": "empty"}])
    mime_type = images.detect(data)
    if not images.is_image(mime_type):
        return data, mime_type, None, None
    try:
        processed = images.process(data, mime_type, _preset(resize))
    except (OSError, ValueError) as exc:
        raise ValidationFailed(
            f"The image could not be read: {exc}.",
            errors=[{"field": "file", "message": "invalid image"}],
        ) from None
    return processed.data, mime_type, processed.width, processed.height


async def _store(db: AsyncSession, asset: FolioAsset, data: bytes, folder: str) -> None:
    asset.storage_key = f"{folder}/{asset.id}/original"
    await get_storage().put(asset.storage_key, data, asset.mime_type)
    db.add(asset)


async def upload(
    db: AsyncSession,
    user: User,
    node: FolioNode,
    *,
    filename: str,
    data: bytes,
    resize: str | None = None,
) -> FolioAsset:
    await access.require_edit(db, user, node)
    data, mime_type, width, height = _prepared(data, resize)
    asset = FolioAsset(
        id=uuid.uuid4(),
        node_id=node.id,
        uploader_id=user.id,
        filename=_filename(filename),
        mime_type=mime_type,
        size_bytes=len(data),
        storage_key="",
        width=width,
        height=height,
        variants={},
    )
    await _store(db, asset, data, f"folio/{node.space_id}/{node.id}")
    nodes.record(db, node, user, "asset_added", asset=str(asset.id), filename=asset.filename)
    await db.flush()
    return asset


async def upload_to_space(
    db: AsyncSession, user: User, space: FolioSpace, *, filename: str, data: bytes
) -> FolioAsset:
    """An image of the space itself, for its cover (RAD-186): the space admins upload it."""
    await access.require_admin(db, user, space)
    data, mime_type, width, height = _prepared(data, None)
    if not images.is_image(mime_type):
        raise ValidationFailed(
            "A space's cover must be a PNG, JPEG, WebP or GIF image.",
            errors=[{"field": "file", "message": "not an image"}],
        )
    asset = FolioAsset(
        id=uuid.uuid4(),
        space_id=space.id,
        uploader_id=user.id,
        filename=_filename(filename),
        mime_type=mime_type,
        size_bytes=len(data),
        storage_key="",
        width=width,
        height=height,
        variants={},
    )
    await _store(db, asset, data, f"folio/{space.id}/space")
    await db.flush()
    return asset


async def _visible(db: AsyncSession, user: User, asset: FolioAsset) -> bool:
    if asset.node_id is not None:
        try:
            await nodes.get_node(db, user, asset.node_id)
        except NotFound:
            return False
        return True
    return asset.space_id is not None and asset.space_id in await access.visible_space_ids(db, user)


async def load(db: AsyncSession, user: User, asset_id: uuid.UUID) -> FolioAsset:
    """An asset of a page, or of a space, you can see; 404 otherwise, as for the page or
    the space itself. A page's asset whose page is gone is 404 too."""
    asset = await db.get(FolioAsset, asset_id)
    if asset is None or not await _visible(db, user, asset):
        raise NotFound(f"Asset {asset_id} not found.", code="asset_not_found")
    return asset
