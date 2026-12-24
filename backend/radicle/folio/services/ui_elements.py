"""The catalog of UI elements (RAD-193, ADR 0068): the published `ui-element` pages a person
can see, what an agent reads before it writes a screen, and writing one without the editor."""

import uuid
from collections import Counter
from collections.abc import Sequence
from dataclasses import dataclass, field, replace
from typing import Any

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from radicle.folio.db.models import (
    FolioDraft,
    FolioNode,
    FolioSpace,
    FolioVersion,
    NodeKind,
)
from radicle.folio.services import (
    access,
    catalogs,
    drafts,
    nodes,
    publishing,
    ui_element_doc,
    ui_starter,
    visuals,
)
from radicle.folio.services.build_spec import fold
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
from radicle.platform.errors import Conflict, NotFound, ValidationFailed

MAX_ELEMENTS = 500
OTHER = "other"  # elements without a category


@dataclass(frozen=True)
class Entry:
    """A published element, with what the page says of it."""

    node: FolioNode
    space: str
    version: int
    metadata: dict[str, Any]
    element: Element

    @property
    def category(self) -> str:
        return category_of(self.metadata)


@dataclass(frozen=True)
class Catalog:
    items: list[Entry]
    total: int
    categories: list[tuple[str, int]]  # before filtering by category, in their order


def category_of(metadata: dict[str, Any]) -> str:
    found = metadata.get("ui_category")
    return str(found) if found in CATEGORIES else OTHER


async def _published(
    db: AsyncSession, user: User, space: str | None, node_id: uuid.UUID | None = None
) -> list[Entry]:
    query = (
        select(FolioNode, FolioSpace.key, FolioVersion)
        .join(FolioVersion, FolioVersion.id == FolioNode.published_version_id)
        .join(FolioSpace, FolioSpace.id == FolioNode.space_id)
        .where(
            FolioVersion.metadata_["doc_type"].astext == DOC_TYPE,
            FolioNode.archived_at.is_(None),
            await access.node_filter(db, user),
        )
        .order_by(FolioNode.title, FolioNode.id)
        .limit(MAX_ELEMENTS)
    )
    if space:
        query = query.where(FolioSpace.key == space)
    if node_id:
        query = query.where(FolioNode.id == node_id)
    return [
        Entry(node, key, v.number, dict(v.metadata_), parse(v.content_json))
        for node, key, v in (await db.execute(query)).all()
    ]


def _says(entry: Entry, words: list[str]) -> bool:
    e = entry.element
    about = [entry.node.title, str(entry.metadata.get("description", "")), entry.category]
    text = fold(" ".join([*about, *e.variants, *e.use, *(t.name for t in e.tokens)]))
    return all(w in text for w in words)


async def catalog(
    db: AsyncSession,
    user: User,
    *,
    space: str | None = None,
    category: str | None = None,
    q: str | None = None,
) -> Catalog:
    """The elements the person can see, by category and name."""
    found = await _published(db, user, space)
    if q and q.strip():
        words = fold(q).split()
        found = [e for e in found if _says(e, words)]
    order = [*CATEGORIES, OTHER]
    count = Counter(e.category for e in found)
    shown = [e for e in found if category in (None, e.category)]
    shown.sort(key=lambda e: (order.index(e.category), fold(e.node.title)))
    return Catalog(shown, len(shown), [(c, count[c]) for c in order if count[c]])


async def get(db: AsyncSession, user: User, ref: str, space: str | None = None) -> Entry:
    """One element by its name or its page id."""
    try:
        node_id = uuid.UUID(ref)
    except ValueError:
        node_id = None
    found = await _published(db, user, space, node_id)
    if node_id is None:
        slug = nodes.slugify(ref)
        found = [e for e in found if nodes.slugify(e.node.title) == slug]
    if not found:
        raise NotFound(
            f"There is no published UI element '{ref}'. List them with GET /folio/ui-elements "
            "(get_ui_catalog over MCP).",
            code="ui_element_not_found",
        )
    if len(found) > 1:
        spaces = ", ".join(sorted({e.space for e in found}))
        raise Conflict(
            f"There is more than one '{ref}', in {spaces}. Say the space, or use the page's id.",
            code="ui_element_repeated",
        )
    return found[0]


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


async def add_starter(
    db: AsyncSession, user: User, space: FolioSpace, language: str
) -> Sequence[FolioNode]:
    """Radicle's own elements, published in the space as an example to change. Ones with a
    name the space already has are left out."""
    language = language if language in ("es", "en") else "en"
    here = {fold(e.node.title) for e in await _published(db, user, space.key)}
    made = []
    for item in ui_starter.elements(language):
        if fold(item.title) in here:
            continue
        data = ElementData(
            title=item.title,
            description=item.description,
            category=item.category,
            language=language,
            preview=item.preview,
            code=item.code or None,
            variants=item.variants,
            use=item.use,
            avoid=item.avoid,
            tokens=item.tokens,
            labels=["ui", "radicle"],
        )
        node = await create(db, user, space, data)
        await publishing.publish(db, user, node)
        made.append(node)
    return made
