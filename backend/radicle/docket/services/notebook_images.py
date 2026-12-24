"""Images on notebook entries (RAD-166): a screenshot or a photo of the whiteboard. They go
to the same storage as attachments, cleaned and shrunk the same way; only images."""

import uuid
from typing import Any

from sqlalchemy.ext.asyncio import AsyncSession

from radicle.docket.db.models import NotebookEntry
from radicle.docket.services import attachments
from radicle.platform.errors import NotFound, ValidationFailed
from radicle.platform.services import images
from radicle.platform.storage import get_storage

MAX_IMAGES = 10
FILENAME_MAX = 200


def _filename(name: str) -> str:
    clean = name.replace("\\", "/").rsplit("/", 1)[-1].strip() or "image"
    return "".join(ch for ch in clean if ch.isprintable())[:FILENAME_MAX]


def _invalid(detail: str, message: str) -> ValidationFailed:
    return ValidationFailed(detail, errors=[{"field": "file", "message": message}])


async def add_image(
    db: AsyncSession, entry: NotebookEntry, *, filename: str, data: bytes
) -> dict[str, Any]:
    """Store an image on the entry. PNG, JPEG, WebP or GIF, at most 10 per entry."""
    attachments.check_size(len(data))
    if len(entry.images) >= MAX_IMAGES:
        raise _invalid(f"An entry takes at most {MAX_IMAGES} images. Remove one first.", "full")
    mime_type = images.detect(data)
    if not images.is_image(mime_type):
        raise _invalid("Only images go in the notebook: PNG, JPEG, WebP or GIF.", "not an image")
    try:
        processed = images.process(data, mime_type, "large")
    except (OSError, ValueError) as exc:
        raise _invalid(f"The image could not be read: {exc}.", "invalid image") from None
    image_id = uuid.uuid4()
    key = f"notebook/{entry.owner_id}/{entry.id}/{image_id}"
    image: dict[str, Any] = {
        "id": str(image_id),
        "filename": _filename(filename),
        "mime_type": mime_type,
        "width": processed.width,
        "height": processed.height,
        "size_bytes": len(processed.data),
        "key": key,
    }
    await get_storage().put(key, processed.data, mime_type)
    entry.images = [*entry.images, image]  # a new list, so the JSONB column is saved
    await db.flush()
    return image


def find_image(entry: NotebookEntry, image_id: uuid.UUID) -> dict[str, Any]:
    for image in entry.images:
        if image["id"] == str(image_id):
            return image
    raise NotFound(f"Image {image_id} is not on this entry.", code="image_not_found")


async def remove_image(db: AsyncSession, entry: NotebookEntry, image_id: uuid.UUID) -> None:
    image = find_image(entry, image_id)
    entry.images = [i for i in entry.images if i["id"] != image["id"]]
    await db.flush()
    await get_storage().delete(image["key"])


async def remove_all(entry: NotebookEntry) -> None:
    """The bytes of every image, when the entry itself goes."""
    for image in entry.images:
        await get_storage().delete(image["key"])
