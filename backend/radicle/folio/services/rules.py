"""The team's rules (RAD-191, ADR 0070): published `rule` pages, each about something that
kept breaking, and the ones that wait for a person. An agent reads them before it changes a
project's code, and Lupa writes them from closed bugs."""

import re
import uuid
from collections.abc import Sequence
from dataclasses import dataclass, field
from typing import Any

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

import radicle.docket.public as docket
from radicle.folio.db.models import (
    FolioDraft,
    FolioNode,
    FolioSpace,
    FolioSubmission,
    FolioVersion,
    NodeKind,
    SubmissionStatus,
)
from radicle.folio.services import access, catalogs, drafts, nodes, publishing, rule_doc
from radicle.folio.services import submissions as sent
from radicle.folio.services.build_spec import fold
from radicle.folio.services.metadata import MetadataIncomplete, can_own, validate_metadata
from radicle.folio.services.rule_doc import DOC_TYPE, Rule, build, parse
from radicle.platform.db.models import User, UserKind
from radicle.platform.errors import ValidationFailed

MAX_RULES = 300
DESCRIPTION = (40, 400)  # what the metadata of a page asks for


@dataclass(frozen=True)
class Entry:
    """A rule as its page says it, published or waiting in To approve."""

    node: FolioNode
    space: str
    title: str
    metadata: dict[str, Any]
    rule: Rule
    submission_id: uuid.UUID | None = None

    @property
    def project(self) -> str | None:
        return self.metadata.get("docket_project") or None


@dataclass(frozen=True)
class Rules:
    published: list[Entry]
    waiting: list[Entry]  # what the person may approve, or the agent sent
    tickets: dict[str, docket.TicketSummary]  # the ones the reader can see, by key


def _of(entry: Entry, project: str | None, words: Sequence[str]) -> bool:
    if project and entry.project != project:
        return False
    r = entry.rule
    text = fold(" ".join([entry.title, r.rule, r.why, r.check, *(c.key for c in r.cases)]))
    return all(w in text for w in words)


async def listing(
    db: AsyncSession, user: User, *, project: str | None = None, q: str | None = None
) -> Rules:
    """The rules the person can read, the ones that happened most first."""
    project = project.strip().upper() if project else None
    words = fold(q or "").split()
    rows = await db.execute(
        select(FolioNode, FolioSpace.key, FolioVersion)
        .join(FolioVersion, FolioVersion.id == FolioNode.published_version_id)
        .join(FolioSpace, FolioSpace.id == FolioNode.space_id)
        .where(
            FolioVersion.metadata_["doc_type"].astext == DOC_TYPE,
            FolioNode.archived_at.is_(None),
            await access.node_filter(db, user),
        )
        .order_by(FolioNode.title, FolioNode.id)
        .limit(MAX_RULES)
    )
    published = [
        Entry(node, key, node.title, dict(v.metadata_), parse(v.content_json))
        for node, key, v in rows.all()
    ]
    waiting = [
        await _submitted(db, s)
        for s in await sent.list_submissions(db, user, SubmissionStatus.pending)
        if s.metadata_.get("doc_type") == DOC_TYPE
    ]
    shown = [[e for e in found if _of(e, project, words)] for found in (published, waiting)]
    for found in shown:
        found.sort(key=lambda e: (-len(e.rule.cases), fold(e.title)))
    keys = {c.key for found in shown for e in found for c in e.rule.cases}
    seen = await docket.get_tickets(db, sorted(keys), user)
    return Rules(shown[0], shown[1], {k: t for k, t in seen.items() if t})


async def _submitted(db: AsyncSession, s: FolioSubmission) -> Entry:
    node = await db.get_one(FolioNode, s.node_id)
    space = await db.get_one(FolioSpace, node.space_id)
    return Entry(node, space.key, s.title, dict(s.metadata_), parse(s.content_json), s.id)


@dataclass(frozen=True)
class RuleData:
    """What someone writes of a rule; what is None stays as it was."""

    title: str | None = None
    rule: str | None = None
    why: str | None = None
    check: str | None = None
    tickets: list[str] | None = None
    project: str | None = None
    description: str | None = None
    language: str | None = None
    owner: str | None = None
    labels: list[str] = field(default_factory=lambda: ["rule"])


def _about(rule: Rule) -> str:
    """A description from the rule itself: as many of its sentences as it needs."""
    out = ""
    for sentence in re.split(r"(?<=[.!?])\s+", f"{rule.rule} {rule.why}".replace("`", "").strip())[
        :3
    ]:
        if len(out) >= DESCRIPTION[0]:
            break
        out = f"{out} {sentence}".strip()
    return out[: DESCRIPTION[1]]


async def _rule(db: AsyncSession, user: User, data: RuleData) -> Rule:
    found = rule_doc.cases(data.tickets or [])
    seen = await docket.get_tickets(db, [c.key for c in found], user)
    unknown = [c.key for c in found if not seen.get(c.key)]
    if data.tickets and (unknown or not found):
        raise ValidationFailed(
            f"{', '.join(unknown)} not found, or you can't see them."
            if unknown
            else "Start each ticket with its key, e.g. 'PA-4: the menu kept its own copy'.",
            errors=[{"field": "tickets", "message": "invalid"}],
        )
    rule, why, check = ((said or "").strip() for said in (data.rule, data.why, data.check))
    return Rule(rule, why, check, found)


async def _metadata(
    db: AsyncSession, data: RuleData, user: User, before: dict[str, Any], rule: Rule
) -> dict[str, Any]:
    owner = (data.owner or "").strip().lstrip("@").lower()
    if owner and not await can_own(db, owner):
        raise ValidationFailed(
            f"@{owner} can't own a page: it takes an active person who can read Docs.",
            errors=[{"field": "owner", "message": "invalid"}],
        )
    new = {
        "title": data.title,
        "description": data.description or (None if before.get("description") else _about(rule)),
        "docket_project": data.project.strip().upper() if data.project else None,
        "language": data.language,
        "owner": owner,
    }
    start: dict[str, Any] = {"labels": data.labels}
    if user.kind == UserKind.human:  # a page belongs to a person: an agent says who
        start["owner"] = user.handle
    return start | before | {k: v for k, v in new.items() if v} | {"doc_type": DOC_TYPE}


async def create(db: AsyncSession, user: User, space: FolioSpace, data: RuleData) -> FolioNode:
    """A new rule as a draft, ready to finish in the editor, publish or send for approval."""
    title, language = (data.title or "").strip(), data.language or "en"
    rule = await _rule(db, user, data)
    metadata = await _metadata(db, data, user, {"language": language}, rule) | {"title": title}
    metadata["audiences"] = [await catalogs.default_audience(db)]
    node = await nodes.create_node(db, user, space, kind=NodeKind.page, title=title)
    db.add(
        FolioDraft(node_id=node.id, content_json=build(rule, language=language), metadata_=metadata)
    )
    await db.flush()
    return node


async def update(db: AsyncSession, user: User, node: FolioNode, data: RuleData) -> FolioNode:
    """Changes some sections of the rule's draft; the others stay as they were written."""
    draft = await drafts.get_draft(db, node)
    published = await publishing.current_version(db, node)
    source, before = draft.content_json, dict(draft.metadata)
    if not draft.exists and published:
        source, before = published.content_json, dict(published.metadata_)
    if before.get("doc_type") != DOC_TYPE:
        raise ValidationFailed(
            f"'{node.title}' is not a rule. Its document type has to be {DOC_TYPE}.",
            code="not_a_rule",
        )
    earlier = parse(source)
    rule = await _rule(db, user, data)
    metadata = await _metadata(db, data, user, before, rule)
    content = build(rule, language=str(metadata.get("language") or "en"), before=earlier)
    await drafts.save_draft(db, user, node, content_json=content, metadata=metadata)
    if data.title:
        await nodes.update_node(db, user, node, nodes.NodeChanges(title=data.title))
    return node


async def missing(db: AsyncSession, node: FolioNode) -> list[str]:
    """The metadata and the sections the rule's draft still needs to be published."""
    draft = await drafts.get_draft(db, node)
    out: list[str] = []
    try:
        await validate_metadata(db, node, draft.metadata)
    except MetadataIncomplete as exc:
        out = [e["field"] for e in exc.errors]
    return out + list(rule_doc.missing(draft.content_json))
