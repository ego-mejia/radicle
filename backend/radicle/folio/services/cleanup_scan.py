"""What a space's pages say about themselves (RAD-195, ADR 0077): empty, forgotten, unread,
alike. Facts only: whether a page is junk is for the agent to think and a person to decide.
Radicle calls no model here."""

import re
import uuid
from collections import Counter, defaultdict
from dataclasses import dataclass, field
from datetime import date, datetime, timedelta
from typing import Any

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from radicle.folio.db.analytics import FolioPageView
from radicle.folio.db.models import (
    FolioDraft,
    FolioNode,
    FolioSpace,
    FolioVersion,
    NodeKind,
    NodeStatus,
)
from radicle.folio.services import access, convert, quality
from radicle.folio.services.build_spec import fold
from radicle.platform.db.models import User, utcnow

IDLE_DAYS = 60
MAX_PAGES = 1000
ALIKE = 0.5  # of the shorter page's runs of three words, also in the other
MIN_WORDS = 20  # shorter pages are compared by title only
COMMON = 20  # a run of words in more pages than this is a habit, not a copy
WRITTEN = (NodeKind.page, NodeKind.blog_post, NodeKind.live_doc)
_BLANK = frozenset({"paragraph", "heading", "bulletList", "orderedList", "listItem", "hardBreak"})
_UNTITLED = re.compile(
    r"^(untitled|sin titulo|new page|nueva pagina|test|prueba|borrador|draft|asdf\w*|\W*)\W*\d*\W*$"
)
_EXTRA = re.compile(
    r"\bv\d+(\.\d+)*\b|\(\d+\)|\b(copia|copy|final|nuev[oa]|new|viej[oa]|old|de|of)\b"
)


@dataclass(frozen=True)
class Alike:
    id: uuid.UUID
    title: str
    score: float  # of what the shorter one says, 0 to 1
    same_title: bool


@dataclass
class PageFacts:
    node: FolioNode
    path: list[str]
    words: int | None  # None for what isn't written as text
    updated_at: datetime
    author: str | None
    reads: int  # in the last IDLE_DAYS
    last_read: date | None
    inside: int
    signals: list[str] = field(default_factory=list)
    alike: list[Alike] = field(default_factory=list)


def is_blank(doc: dict[str, Any]) -> bool:
    """No text and nothing drawn: an image or a table with nothing around it is content."""

    def blank(node: dict[str, Any]) -> bool:
        if node.get("type") == "text":
            return not str(node.get("text", "")).strip()
        return node.get("type") in _BLANK and all(blank(c) for c in node.get("content") or [])

    return all(blank(n) for n in doc.get("content") or [])


def title_key(title: str) -> str:
    """ "Onboarding v2 (copia)" and "Onboarding" are the same title."""
    return re.sub(r"\W+", " ", _EXTRA.sub(" ", fold(title))).strip()


def _runs(text: str) -> set[str]:
    words = re.findall(r"\w+", fold(text))
    return {" ".join(words[i : i + 3]) for i in range(len(words) - 2)}


def alike(pages: list[tuple[uuid.UUID, str, str]]) -> dict[uuid.UUID, list[Alike]]:
    """For each (id, title, text), the ones that say nearly the same or are called the same."""
    titles = {i: title for i, title, _ in pages}
    runs = {i: _runs(text) for i, _, text in pages if len(text.split()) >= MIN_WORDS}
    where: dict[str, list[uuid.UUID]] = defaultdict(list)
    for i, found in runs.items():
        for run in found:
            where[run].append(i)
    shared: Counter[tuple[uuid.UUID, uuid.UUID]] = Counter()
    for holders in where.values():
        if len(holders) <= COMMON:
            shared.update((a, b) for n, a in enumerate(holders) for b in holders[n + 1 :])
    scores = {
        pair: count / min(len(runs[pair[0]]), len(runs[pair[1]])) for pair, count in shared.items()
    }
    named: dict[str, list[uuid.UUID]] = defaultdict(list)
    for i, title, _ in pages:
        if key := title_key(title):
            named[key].append(i)
    same = {(a, b) for ids in named.values() for n, a in enumerate(ids) for b in ids[n + 1 :]}
    out: dict[uuid.UUID, list[Alike]] = defaultdict(list)
    for pair in scores.keys() | same:
        score, named_same = round(scores.get(pair, 0.0), 2), pair in same
        if score >= ALIKE or named_same:
            for one, other in (pair, pair[::-1]):
                out[one].append(Alike(other, titles[other], score, named_same))
    for others in out.values():
        others.sort(key=lambda o: (-o.score, o.title))
        del others[3:]
    return out


async def _views(db: AsyncSession, since: date) -> tuple[dict[uuid.UUID, tuple[int, date]], bool]:
    """Reads since then and the last day of each page; and whether reads were counted by then."""
    rows = await db.execute(
        select(
            FolioPageView.node_id,
            func.coalesce(func.sum(FolioPageView.views).filter(FolioPageView.day >= since), 0),
            func.max(FolioPageView.day),
        ).group_by(FolioPageView.node_id)
    )
    first = await db.scalar(select(func.min(FolioPageView.day)))
    return {n: (int(v), last) for n, v, last in rows.all()}, first is not None and first <= since


async def scan(db: AsyncSession, user: User, space: FolioSpace) -> list[PageFacts]:
    """Every page of the space you can see, in the order of its title, with what stands out."""
    await access.require_create(db, user, space)
    rows = await db.execute(
        select(FolioNode, FolioVersion, FolioDraft, User.handle)
        .outerjoin(FolioVersion, FolioVersion.id == FolioNode.published_version_id)
        .outerjoin(FolioDraft, FolioDraft.node_id == FolioNode.id)
        .outerjoin(User, User.id == FolioNode.created_by)
        .where(
            FolioNode.space_id == space.id,
            FolioNode.archived_at.is_(None),
            await access.node_filter(db, user),
        )
        .order_by(func.lower(FolioNode.title), FolioNode.id)
        .limit(MAX_PAGES)
    )
    found = rows.all()
    by_id = {node.id: node for node, *_ in found}
    children = Counter(n.parent_id for n in by_id.values() if n.parent_id)
    before = quality.today() - timedelta(days=IDLE_DAYS)
    views, counted = await _views(db, before)
    texts: dict[uuid.UUID, str] = {}
    out: list[PageFacts] = []
    for node, version, draft, author in found:
        text = None
        doc = version.content_json if version else draft.content_json if draft else None
        if node.kind in WRITTEN:
            text = version.content_text if version else convert.to_text(doc) if doc else ""
            texts[node.id] = text
        reads, last_read = views.get(node.id, (0, None))
        facts = PageFacts(
            node=node,
            path=_path(node, by_id),
            words=None if text is None else len(text.split()),
            updated_at=max(node.updated_at, draft.updated_at) if draft else node.updated_at,
            author=author,
            reads=reads,
            last_read=last_read,
            inside=children[node.id],
        )
        facts.signals = _signals(facts, blank=not doc or is_blank(doc), counted=counted)
        out.append(facts)
    similar = alike(
        [(f.node.id, f.node.title, texts[f.node.id]) for f in out if texts.get(f.node.id)]
    )
    for facts in out:
        if facts.node.id in similar:
            facts.alike = similar[facts.node.id]
            facts.signals.append("alike")
    return out


def _path(node: FolioNode, by_id: dict[uuid.UUID, FolioNode]) -> list[str]:
    path: list[str] = []
    parent = by_id.get(node.parent_id) if node.parent_id else None
    while parent is not None:
        path.insert(0, parent.title)
        parent = by_id.get(parent.parent_id) if parent.parent_id else None
    return path


def _signals(f: PageFacts, *, blank: bool, counted: bool) -> list[str]:
    node = f.node
    idle = f.updated_at < utcnow() - timedelta(days=IDLE_DAYS)
    out = []
    if not f.inside and (blank if node.kind in WRITTEN else node.kind == NodeKind.folder):
        out.append("empty")
    if _UNTITLED.match(fold(node.title)):
        out.append("untitled")
    if node.kind in (NodeKind.page, NodeKind.blog_post) and not node.published_at and idle:
        out.append("forgotten_draft")
    if node.published_at and idle and counted and not f.reads:
        out.append("unread")
    if node.status == NodeStatus.outdated:
        out.append("outdated")
    return out
