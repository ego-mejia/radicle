"""What people rewrote of what an agent wrote (RAD-196, ADR 0078). Pluma reads it to propose
better rules for writing; Radicle only finds it and says where each one was used.

Tickets are read here. Another app adds its own texts with `register`, so Docket does not have
to know about it."""

from collections.abc import Sequence
from dataclasses import dataclass, field
from datetime import datetime
from typing import Literal, Protocol

from sqlalchemy import or_, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import aliased

from radicle.docket.db.models import (
    EventType,
    Project,
    Skill,
    SkillStatus,
    SkillVersion,
    Ticket,
    TicketEvent,
    TicketType,
    User,
)
from radicle.docket.services import search
from radicle.platform.db.models import UserKind
from radicle.platform.errors import ValidationFailed
from radicle.platform.services.wording import Rewrite, rewrites

FIELDS = ("title", "description_md")
MOST = 200  # edits looked at in each source

# What working as Pluma takes: reading the skills, writing the new version and answering its
# cases with the old rules and the new ones. Measured with 4 corrections: 83 and 122 seconds,
# 67 and 86 thousand tokens with two models (ADR 0078). With many more it is a guess.
TOKENS_BASE, TOKENS_CORRECTION = 72_000, 500
MINUTES_BASE, MINUTES_CORRECTION = 2, 0.05


@dataclass(frozen=True)
class Use:
    skill: str
    version: int
    status: SkillStatus


@dataclass
class Correction:
    id: str  # its kind and the id of what records it: "ticket:812"
    kind: Literal["ticket", "page", "review"]
    title: str
    link: str  # where it is in the app
    by: str
    at: datetime
    rewrites: list[Rewrite] = field(default_factory=list)
    said: str | None = None  # what the person wrote when they sent it back
    key: str | None = None
    used_in: list[Use] = field(default_factory=list)
    left_out: bool = False  # someone read it for a version and it left no rule


@dataclass(frozen=True)
class Estimate:
    minutes: int
    minutes_max: int
    tokens: int
    tokens_max: int


class Source(Protocol):
    async def __call__(
        self, db: AsyncSession, user: User, *, since: datetime | None, ids: Sequence[str] | None
    ) -> list[Correction]:
        """The ones the user may see, newest first: since a date, or by the id of what
        records them (without the kind)."""
        ...


_sources: dict[str, Source] = {}


def register(kind: str, source: Source) -> None:
    _sources[kind] = source


async def _tickets(
    db: AsyncSession, user: User, *, since: datetime | None, ids: Sequence[str] | None
) -> list[Correction]:
    """A title or description an agent wrote and a person changed in the app. Tickets with a
    security level stay out, also for who can see them: a skill is for everybody."""
    earlier = aliased(TicketEvent)
    written, writer, editor = aliased(TicketEvent), aliased(User), aliased(User)
    last = (
        select(earlier.id)
        .where(
            earlier.ticket_id == TicketEvent.ticket_id,
            earlier.id < TicketEvent.id,
            or_(earlier.event_type == EventType.created.value, earlier.field == TicketEvent.field),
        )
        .order_by(earlier.id.desc())
        .limit(1)
        .correlate(TicketEvent)
        .scalar_subquery()
    )
    query = (
        search.base_query(user)
        .join(TicketEvent, TicketEvent.ticket_id == Ticket.id)
        .join(editor, editor.id == TicketEvent.actor_id)
        .join(written, written.id == last)
        .join(writer, writer.id == written.actor_id)
        .where(
            TicketEvent.event_type == EventType.field_changed.value,
            TicketEvent.field.in_(FIELDS),
            TicketEvent.by_token.is_(False),
            editor.kind == UserKind.human,
            or_(writer.kind == UserKind.agent, written.by_token),
            Ticket.security_level_id.is_(None),
            Ticket.type != TicketType.draft,
        )
    )
    if since is not None:
        query = query.where(TicketEvent.created_at >= since)
    if ids is not None:
        query = query.where(TicketEvent.id.in_([int(i) for i in ids if i.isdigit()]))
    rows = await db.execute(
        query.with_only_columns(Ticket, Project.key, TicketEvent, editor.handle)
        .order_by(TicketEvent.id.desc())
        .limit(MOST)
    )
    return [
        Correction(
            id=str(event.id),
            kind="ticket",
            title=ticket.title,
            key=f"{key}-{ticket.number}",
            link=f"/t/{key}-{ticket.number}",
            by=handle,
            at=event.created_at,
            rewrites=rewrites(event.old_value or "", event.new_value or ""),
        )
        for ticket, key, event, handle in rows.unique().all()
    ]


register("ticket", _tickets)


async def _read(db: AsyncSession) -> tuple[dict[str, list[Use]], set[str]]:
    """Where each one was learned, and the ones left out. A version nobody approved gives both
    back."""
    rows = await db.execute(
        select(Skill.slug, SkillVersion)
        .join(Skill, Skill.id == SkillVersion.skill_id)
        .where(
            SkillVersion.status.in_((SkillStatus.in_review, SkillStatus.approved)),
            or_(SkillVersion.corrections != [], SkillVersion.left_out != []),
        )
        .order_by(SkillVersion.created_at)
    )
    used: dict[str, list[Use]] = {}
    left: set[str] = set()
    for slug, version in rows.all():
        left.update(version.left_out)
        for one in version.corrections:
            used.setdefault(one, []).append(Use(slug, version.number, version.status))
    return used, left


async def listing(
    db: AsyncSession,
    user: User,
    *,
    since: datetime | None = None,
    ids: Sequence[str] | None = None,
) -> list[Correction]:
    """Newest first. With `ids`, those and no others."""
    found: list[Correction] = []
    used, left = await _read(db)
    for kind, source in _sources.items():
        mine = (
            None if ids is None else [i[len(kind) + 1 :] for i in ids if i.startswith(f"{kind}:")]
        )
        if mine == []:
            continue
        for c in await source(db, user, since=since, ids=mine):
            if c.rewrites or c.said:
                c.id = f"{kind}:{c.id}"
                c.used_in, c.left_out = used.get(c.id, []), c.id in left
                found.append(c)
    return sorted(found, key=lambda c: c.at, reverse=True)


def estimate(found: Sequence[Correction]) -> Estimate:
    """What it costs the agent of whoever asks. Approximate."""
    tokens = round((TOKENS_BASE + TOKENS_CORRECTION * len(found)) / 1000) * 1000
    minutes = round(MINUTES_BASE + MINUTES_CORRECTION * len(found))
    return Estimate(minutes, minutes * 2, tokens, tokens * 2)


async def came_from(
    db: AsyncSession, user: User, version: SkillVersion, ids: Sequence[str], left_out: Sequence[str]
) -> SkillVersion:
    """Keep with a skill version the corrections its rules come from, and the ones left out."""
    known = {c.id for c in await listing(db, user, ids=[*ids, *left_out])}
    if unknown := [i for i in (*ids, *left_out) if i not in known]:
        raise ValidationFailed(
            f"These are not corrections you can see: {', '.join(unknown[:5])}. "
            "Take the ids from list_corrections.",
            code="unknown_correction",
            errors=[{"field": "corrections", "message": "invalid"}],
        )
    version.corrections = list(dict.fromkeys(ids))
    version.left_out = [i for i in dict.fromkeys(left_out) if i not in version.corrections]
    await db.flush()
    return version
