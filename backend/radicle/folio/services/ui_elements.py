"""Writing UI elements without the editor (RAD-193, ADR 0068)."""

from dataclasses import dataclass, field, replace
from typing import Any

from sqlalchemy.ext.asyncio import AsyncSession

from radicle.folio.db.models import (
    FolioDraft,
    FolioNode,
    FolioSpace,
    NodeKind,
)
from radicle.folio.services import (
    catalogs,
    drafts,
    nodes,
    publishing,
    ui_element_doc,
    visuals,
)
from radicle.folio.services.metadata import UI_CATEGORIES as CATEGORIES
from radicle.folio.services.metadata import MetadataIncomplete, validate_metadata
from radicle.folio.services.ui_element_doc import (
    DOC_TYPE,
    Code,
    Element,
    Preview,
    Token,
    build,
    parse,
)
from radicle.platform.db.models import User, UserKind
from radicle.platform.errors import ValidationFailed


@dataclass(frozen=True)
class ElementData:
    """What someone writes of an element; what is None stays as it was."""

    title: str | None = None
    description: str | None = None
    category: str | None = None
    language: str | None = None
    owner: str | None = None
    preview: str | None = None
    code: str | None = None
    code_language: str | None = None
    variants: list[str] | None = None
    use: list[str] | None = None
    avoid: list[str] | None = None
    tokens: list[Token] | None = None
    labels: list[str] = field(default_factory=lambda: ["ui"])


def _element(data: ElementData, about: str) -> Element:
    e = Element(
        variants=data.variants or [],
        use=data.use or [],
        avoid=data.avoid or [],
        tokens=data.tokens or [],
    )
    if data.preview is not None:
        fmt = "svg" if data.preview.lstrip().startswith("<svg") else "html"
        visuals.require_valid(fmt, data.preview, about)
        e.preview = Preview(data.preview, fmt, about)
    if data.code is not None:
        e.code = [Code(data.code, data.code_language or "tsx")]
    return e


def _metadata(
    data: ElementData, user: User, before: dict[str, Any], audience: str
) -> dict[str, Any]:
    if data.category is not None and data.category not in CATEGORIES:
        raise ValidationFailed(
            f"'{data.category}' is not a category. Use one of {', '.join(CATEGORIES)}.",
            errors=[{"field": "category", "message": "invalid"}],
        )
    new = {
        "title": data.title,
        "description": data.description,
        "ui_category": data.category,
        "language": data.language,
        "owner": data.owner,
    }
    start: dict[str, Any] = {"labels": data.labels, "audiences": [audience]}
    if user.kind == UserKind.human:  # a page belongs to a person: an agent says who
        start["owner"] = user.handle
    return start | before | {k: v for k, v in new.items() if v} | {"doc_type": DOC_TYPE}


async def _first_audience(db: AsyncSession) -> str:
    keys = await catalogs.active_keys(db, "audiences")
    return "everyone" if "everyone" in keys or not keys else keys[0]


async def create(db: AsyncSession, user: User, space: FolioSpace, data: ElementData) -> FolioNode:
    """A new element as a draft, ready to finish in the editor or to publish."""
    title = (data.title or "").strip()
    language = data.language or "en"
    metadata = _metadata(replace(data, title=title, language=language), user, {}, "")
    metadata["audiences"] = [await _first_audience(db)]
    element = _element(data, data.description or title)
    node = await nodes.create_node(db, user, space, kind=NodeKind.page, title=title)
    db.add(
        FolioDraft(
            node_id=node.id,
            content_json=build(element, title=title, language=language),
            metadata_=metadata,
        )
    )
    await db.flush()
    return node


async def update(db: AsyncSession, user: User, node: FolioNode, data: ElementData) -> FolioNode:
    """Changes some sections of the element's draft; the others stay as they were written."""
    draft = await drafts.get_draft(db, node)
    published = await publishing.current_version(db, node)
    source, before = draft.content_json, dict(draft.metadata)
    if not draft.exists and published:
        source, before = published.content_json, dict(published.metadata_)
    if before.get("doc_type") != DOC_TYPE:
        raise ValidationFailed(
            f"'{node.title}' is not a UI element. Its document type has to be {DOC_TYPE}.",
            code="not_ui_element",
        )
    title = data.title or node.title
    metadata = _metadata(data, user, before, await _first_audience(db))
    about = str(metadata.get("description") or title)
    content = build(
        _element(data, about),
        title=title,
        language=str(metadata.get("language") or "en"),
        before=parse(source),
    )
    await drafts.save_draft(db, user, node, content_json=content, metadata=metadata)
    if data.title:
        await nodes.update_node(db, user, node, nodes.NodeChanges(title=data.title))
    return node


async def missing(db: AsyncSession, node: FolioNode) -> list[str]:
    """The metadata and the sections the element's draft still needs to be published."""
    draft = await drafts.get_draft(db, node)
    out: list[str] = []
    try:
        await validate_metadata(db, node, draft.metadata)
    except MetadataIncomplete as exc:
        out = [e["field"] for e in exc.errors]
    return out + list(ui_element_doc.missing(draft.metadata, draft.content_json))
