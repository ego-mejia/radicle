"""A visual on its own (RAD-204, ADR 0076): a page with just it, so it has the versions,
permissions and approval of any page. A person's goes out at once; an agent's waits for a
Docs admin."""

import re
from dataclasses import dataclass
from typing import Any

from sqlalchemy.ext.asyncio import AsyncSession

from radicle.folio.db.models import FolioNode, FolioSpace, NodeKind
from radicle.folio.services import (
    assets,
    catalogs,
    drafts,
    nodes,
    publishing,
    rag,
    submissions,
    visual_index,
    visuals,
)
from radicle.folio.services.metadata import validate_metadata
from radicle.folio.services.parse_markdown import fenced_block
from radicle.platform.db.models import User, UserKind
from radicle.platform.errors import ValidationFailed
from radicle.platform.services import images

DOC_TYPE = "visual"
_SVG = re.compile(r"\s*(<\?xml[^>]*>\s*)?(<!--.*?-->\s*)*(<!DOCTYPE[^>]*>\s*)?<svg\b", re.DOTALL)
_FENCE = re.compile(r"\s*```(?P<info>[^\n]*)\n(?P<body>.*?)\n?```\s*", re.DOTALL)
FORMATS = "Send an SVG, HTML, a Mermaid diagram or a PNG, JPEG, WebP or GIF image."


@dataclass(frozen=True)
class VisualData:
    title: str
    description: str
    tags: list[str]
    kind: str | None = None
    project: str | None = None
    language: str | None = None
    owner: str | None = None


def _invalid(message: str) -> ValidationFailed:
    return ValidationFailed(message, errors=[{"field": "file", "message": "invalid"}])


def _block(text: str, data: VisualData) -> dict[str, Any]:
    """The block of what someone sent as text: SVG, HTML, or a Mermaid or chart fence."""
    about = {"description": data.description, "tags": data.tags or None, "project": data.project}
    if fence := _FENCE.fullmatch(text):
        node = fenced_block(fence["info"], fence["body"])
        if node is None or node["type"] not in ("diagram", "chart"):
            raise _invalid(f"That block of code is not a diagram or a chart. {FORMATS}")
        name = "caption" if node["type"] == "diagram" else "title"
        return {"type": node["type"], "attrs": node["attrs"] | about | {name: data.title}}
    if svg := _SVG.match(text):
        text = "<svg" + text[svg.end() :]  # without the <?xml?> and <!DOCTYPE> programs write
    elif not text.lstrip().startswith("<"):
        raise _invalid(FORMATS)
    fmt = "svg" if svg else "html"
    visuals.require_valid(fmt, text, data.description, data.title)
    attrs = {"format": fmt, "code": text, "title": data.title, "kind": data.kind}
    return {"type": "visual", "attrs": attrs | about}


async def create(
    db: AsyncSession, user: User, space: FolioSpace, data: VisualData, file: bytes, filename: str
) -> tuple[FolioNode, bool]:
    """The page of the new visual, and whether it is already published."""
    node = await nodes.create_node(db, user, space, kind=NodeKind.page, title=data.title)
    metadata: dict[str, Any] = {
        "description": data.description,
        "doc_type": DOC_TYPE,
        "labels": data.tags or [data.kind if data.kind in visual_index.KINDS else DOC_TYPE],
        "audiences": [await catalogs.default_audience(db)],
        "language": data.language or "en",
        "owner": data.owner or (user.handle if user.kind == UserKind.human else ""),
        "docket_project": data.project,
    }
    await validate_metadata(db, node, metadata)  # before keeping any file
    mime = images.detect(file)
    if images.is_image(mime):
        asset = await assets.upload(db, user, node, filename=filename, data=file)
        about = {"alt": data.description, "caption": data.title, "kind": data.kind}
        block = {
            "type": "image",
            "attrs": {
                "assetId": str(asset.id),
                **about,
                "tags": data.tags or None,
                "project": data.project,
            },
        }
    else:
        try:
            block = _block(file.decode("utf-8-sig"), data)
        except UnicodeDecodeError:
            raise _invalid(FORMATS) from None
    doc = {"type": "doc", "content": [block]}
    await drafts.save_draft(db, user, node, content_json=doc, metadata=metadata)
    if user.kind != UserKind.human:
        await submissions.submit(db, user, node)
        return node, False
    await publishing.publish(db, user, node)
    # Publishing queues the whole index; this way they find it as soon as it is saved.
    await rag.index_node(db, node.id, embed=False)
    return node, True
