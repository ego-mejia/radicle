"""Reports an agent or a person writes with Radicle's numbers (RAD-192, ADR 0079): what a
closed ticket left done, or how a project is going. Radicle checks each number before the
page exists, writes where it comes from and sends it to To approve."""

import uuid
from dataclasses import dataclass, field
from datetime import date, timedelta
from typing import Any

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

import radicle.docket.public as docket
from radicle.folio.db.docket_links import TicketLinkKind
from radicle.folio.db.models import (
    FolioNode,
    FolioSpace,
    FolioSubmission,
    FolioVersion,
    NodeKind,
)
from radicle.folio.services import access, catalogs, drafts, nodes, spaces
from radicle.folio.services import submissions as sent
from radicle.folio.services import ticket_links as links
from radicle.folio.services.build_spec import fold
from radicle.folio.services.metadata import can_own
from radicle.folio.services.report_doc import (
    DOC_TYPE,
    Row,
    about_project,
    about_ticket,
    build,
    keys_in,
    numbers_in,
    without_source,
)
from radicle.platform.db.models import User, UserKind
from radicle.platform.errors import ValidationFailed

DAYS = 7
FOLDERS = ("reportes", "reports")


@dataclass(frozen=True)
class ReportData:
    title: str
    answer: str
    detail: str = ""
    sources: list[docket.ReportSource] = field(default_factory=list)
    project: str | None = None
    ticket: str | None = None
    start: date | None = None
    end: date | None = None
    language: str = "en"
    owner: str | None = None


def _invalid(name: str, message: str, code: str = "validation_failed") -> ValidationFailed:
    return ValidationFailed(message, code=code, errors=[{"field": name, "message": "invalid"}])


async def save(
    db: AsyncSession,
    user: User,
    data: ReportData,
    *,
    today: date,
    space: str | None = None,
) -> FolioSubmission:
    """Checks the numbers, writes the page and sends it to To approve, whoever wrote it."""
    ticket, project = await _about(db, user, data)
    end = data.end or today
    days = (data.start or end - timedelta(days=DAYS - 1), end)
    rows = await _checked(db, user, data, ticket, project, days)
    named = await docket.get_tickets(db, keys_in(f"{data.answer}\n{data.detail}"), user)
    content = build(
        data.answer,
        data.detail,
        rows,
        project=project,
        language=data.language,
        tickets=[key for key, t in named.items() if t and not t.restricted],
    )
    metadata: dict[str, Any] = {
        "title": data.title.strip(),
        # The answer opens the page; under the title goes what it is about.
        "description": about_ticket(ticket.key, ticket.title, data.language)
        if ticket
        else about_project(project, *days, data.language),
        "doc_type": DOC_TYPE,
        "docket_project": project,
        "language": data.language,
        "labels": [DOC_TYPE],
        "audiences": [await catalogs.default_audience(db)],
        "owner": await _owner(db, user, data, ticket),
    }
    if ticket:
        metadata["docket_ticket"] = ticket.key
    home = await _home(db, user, space, project)
    node = await nodes.create_node(
        db,
        user,
        home,
        kind=NodeKind.page,
        title=data.title,
        parent_id=await _folder(db, user, home),
    )
    await drafts.save_draft(db, user, node, content_json=content, metadata=metadata)
    if ticket:
        await links.upsert(db, node, ticket.id, TicketLinkKind.manual, user, None)
    return await sent.submit(db, user, node)


async def _about(
    db: AsyncSession, user: User, data: ReportData
) -> tuple[docket.TicketSummary | None, str]:
    """The closed ticket it is about, if any, and the project."""
    if (data.ticket is None) == (data.project is None):
        raise _invalid("project", "Send ticket (what it left done) or project (how it is going).")
    if data.ticket is None:
        project = await docket.get_project(db, data.project or "", user)
        if project is None:
            raise _invalid("project", f"Project {data.project} not found, or you can't see it.")
        return None, project
    key = data.ticket.strip().upper()
    ticket = (await docket.get_tickets(db, [key], user)).get(key)
    if ticket is None:
        raise _invalid("ticket", f"{key} not found, or you can't see it.")
    if ticket.status_category != "done":
        raise _invalid(
            "ticket", f"{key} is still open. Its report goes after it is closed.", "ticket_open"
        )
    return ticket, ticket.key.split("-")[0]


async def _checked(
    db: AsyncSession,
    user: User,
    data: ReportData,
    ticket: docket.TicketSummary | None,
    project: str,
    days: tuple[date, date],
) -> list[Row]:
    """Each number of the text with its source, once Radicle gets the same number."""
    if ticket:
        found = await docket.ticket_numbers(db, user, ticket.key)
    else:
        found = await docket.project_numbers(db, user, project, *days)
    known = {n.id: n for n in found}
    errors = []
    for i, source in enumerate(data.sources):
        if wrong := await docket.number_problem(db, user, source, known):
            errors.append({"field": f"sources.{i}", "message": wrong})
    names = await docket.milestone_names(db, project, user)
    names += [ticket.title] if ticket else []
    period = None if ticket else (days[1] - days[0]).days + 1
    said = numbers_in("\n\n".join([data.title, data.answer, data.detail]), names, period)
    errors += [
        {"field": "text", "message": f"{n} has no source: add one to sources or take it out."}
        for n in without_source(said, data.sources)
    ]
    if errors:
        raise ValidationFailed(
            "Some numbers of the report are wrong or have no source; nothing was saved.",
            code="report_numbers",
            errors=errors,
        )
    used = [s for s in data.sources if without_source(said, [s]) != said]
    return [
        Row(
            s.number,
            s.what,
            query=s.query or (known[s.id].query if s.id else None),
            ticket=s.ticket.strip().upper() if s.ticket else (ticket.key if ticket else None),
        )
        for s in used
    ]


async def _owner(
    db: AsyncSession, user: User, data: ReportData, ticket: docket.TicketSummary | None
) -> str:
    """Who the page belongs to: the one it says, who writes it, or who had the ticket."""
    said = (data.owner or "").strip().lstrip("@").lower()
    if said and not await can_own(db, said):
        raise _invalid(
            "owner", f"@{said} can't own a page: it takes an active person who can read Docs."
        )
    if said or user.kind == UserKind.human:
        return said or user.handle
    had = ticket.assignee_handle if ticket else None
    return had if had and await can_own(db, had) else ""


async def _home(db: AsyncSession, user: User, key: str | None, project: str) -> FolioSpace:
    """The space it says, or the one where the project's pages are."""
    if key:
        return await spaces.get_space(db, user, key)
    mine = [
        s
        for s in await spaces.list_spaces(db, user)
        if s.owner_id is None and "create" in await access.space_permissions(db, user, s)
    ]
    of = FolioVersion.metadata_["docket_project"].astext == project
    is_report = FolioVersion.metadata_["doc_type"].astext == DOC_TYPE
    rows = await db.execute(
        select(FolioNode.space_id)
        .join(FolioVersion, FolioVersion.id == FolioNode.published_version_id)
        .where(of, FolioNode.space_id.in_([s.id for s in mine]), FolioNode.deleted_at.is_(None))
        .group_by(FolioNode.space_id)
        .order_by(func.count().filter(is_report).desc(), func.count().desc())
        .limit(1)
    )
    usual = rows.scalar()
    found = [s for s in mine if s.id == usual] or (mine if len(mine) == 1 else [])
    if not found:
        keys = ", ".join(s.key for s in mine) or "none"
        raise _invalid("space", f"Say in which space of Docs. You can write in: {keys}.")
    return found[0]


async def _folder(db: AsyncSession, user: User, space: FolioSpace) -> uuid.UUID | None:
    """The space's folder of reports, if someone made one."""
    rows = await db.scalars(
        select(FolioNode).where(
            FolioNode.space_id == space.id,
            FolioNode.kind == NodeKind.folder,
            FolioNode.archived_at.is_(None),
            await access.node_filter(db, user),
        )
    )
    return next((n.id for n in rows if fold(n.title) in FOLDERS), None)
