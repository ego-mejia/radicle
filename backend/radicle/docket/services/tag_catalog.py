"""Tag catalog: what each tag means and the rules for when a ticket takes it (RAD-200).

A project's catalog is its template's entries plus its own, and an own entry with the
same tag replaces the template's. A project linked to a template reads it live, so a
template change reaches every linked project at once; a detached project keeps a copy.
The JSON people import and export is [{"tag", "description", "rules"}].
"""

from dataclasses import dataclass
from typing import Annotated, Any, Literal

from pydantic import BaseModel, ConfigDict, Field, TypeAdapter
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from radicle.docket.core import permissions
from radicle.docket.db.models import Project, Template, TemplateMode, Ticket, User, utcnow
from radicle.docket.services.ticket_fields import TAG_RE
from radicle.platform.errors import ValidationFailed

ENTRIES_MAX = 200
DESCRIPTION_MAX = 500
RULES_MAX = 20
RULE_MAX = 300

Source = Literal["template", "project"]
Rule = Annotated[str, Field(max_length=RULE_MAX)]


class TagEntry(BaseModel):
    """One catalog entry, exactly as it is imported and exported."""

    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    tag: str = Field(description="Like a ticket tag: lowercase letters, digits, - or _")
    description: str = Field(default="", max_length=DESCRIPTION_MAX)
    rules: list[Rule] = Field(
        default_factory=list, max_length=RULES_MAX, description="When a ticket takes the tag"
    )


_ENTRIES = TypeAdapter(list[TagEntry])


@dataclass(frozen=True)
class CatalogEntry:
    tag: str
    description: str
    rules: tuple[str, ...]
    source: Source


@dataclass(frozen=True)
class Catalog:
    template: str | None  # the template it inherits from, when linked
    entries: list[CatalogEntry]
    own: list[TagEntry]


def _fail(path: str, detail: str) -> ValidationFailed:
    return ValidationFailed(detail, errors=[{"field": path, "message": "invalid"}])


def check_entries(entries: list[TagEntry], path: str = "entries") -> list[TagEntry]:
    """Normalize tags like ticket tags, drop blank rules, refuse repeated tags."""
    if len(entries) > ENTRIES_MAX:
        raise _fail(path, f"A tag catalog holds at most {ENTRIES_MAX} tags.")
    seen: set[str] = set()
    out: list[TagEntry] = []
    for i, entry in enumerate(entries):
        tag = entry.tag.lstrip("#").lower()
        if not TAG_RE.fullmatch(tag):
            raise _fail(
                f"{path}.{i}.tag",
                f"Invalid tag '{entry.tag}'. Tags are 1 to 50 chars: lowercase letters, "
                "digits, '-' or '_', starting with a letter or digit.",
            )
        if tag in seen:
            raise _fail(f"{path}.{i}.tag", f"The tag '{tag}' is in the catalog twice.")
        seen.add(tag)
        rules = [r for r in entry.rules if r]
        out.append(TagEntry(tag=tag, description=entry.description, rules=rules))
    return out


def stored(raw: Any) -> list[TagEntry]:
    """Entries already validated when they were saved."""
    return _ENTRIES.validate_python(raw or [])


def dump(entries: list[TagEntry]) -> list[dict[str, Any]]:
    return [e.model_dump() for e in entries]


def merge(inherited: list[TagEntry], own: list[TagEntry]) -> list[CatalogEntry]:
    """Template entries in their order, each replaced by an own entry of the same tag,
    then the project's other entries."""
    by_tag = {e.tag: e for e in own}

    def entry(e: TagEntry, source: Source) -> CatalogEntry:
        return CatalogEntry(e.tag, e.description, tuple(e.rules), source)

    out = [
        entry(by_tag.pop(e.tag), "project") if e.tag in by_tag else entry(e, "template")
        for e in inherited
    ]
    return out + [entry(e, "project") for e in own if e.tag in by_tag]


def merge_import(current: list[TagEntry], imported: list[TagEntry]) -> list[TagEntry]:
    """Import into a catalog: tags with the same name are updated, new ones go last."""
    by_tag = {e.tag: e for e in imported}
    kept = [by_tag.pop(e.tag, e) for e in current]
    return kept + [e for e in imported if e.tag in by_tag]


async def inherited(db: AsyncSession, project: Project) -> tuple[Template | None, list[TagEntry]]:
    if project.template_mode is not TemplateMode.linked or project.template_id is None:
        return None, []
    template = await db.get(Template, project.template_id)
    if template is None:  # pragma: no cover - the foreign key clears template_id
        return None, []
    return template, stored(template.config.get("tag_catalog"))


async def catalog(db: AsyncSession, project: Project) -> Catalog:
    template, from_template = await inherited(db, project)
    own = stored(project.tag_catalog)
    return Catalog(template.name if template else None, merge(from_template, own), own)


async def set_own(
    db: AsyncSession,
    project: Project,
    entries: list[TagEntry],
    *,
    mode: Literal["replace", "merge"] = "replace",
) -> Catalog:
    """Replace the project's own entries, or merge an import into them."""
    entries = check_entries(entries)
    if mode == "merge":
        entries = check_entries(merge_import(stored(project.tag_catalog), entries))
    project.tag_catalog = dump(entries)
    project.updated_at = utcnow()
    await db.flush()
    return await catalog(db, project)


async def keep_copy(db: AsyncSession, project: Project) -> None:
    """Before a project stops following its template, copy what it inherited."""
    current = await catalog(db, project)
    project.tag_catalog = [
        {"tag": e.tag, "description": e.description, "rules": list(e.rules)}
        for e in current.entries
    ]


async def ticket_counts(db: AsyncSession, user: User, project: Project) -> dict[str, int]:
    """Live tickets per tag in the project, counting only the ones the user can see."""
    tag = func.unnest(Ticket.tags).label("tag")
    rows = (
        select(tag)
        .where(
            Ticket.project_id == project.id,
            Ticket.deleted_at.is_(None),
            permissions.visible_tickets_clause(user),
        )
        .subquery()
    )
    result = await db.execute(select(rows.c.tag, func.count()).group_by(rows.c.tag))
    return {str(name): int(count) for name, count in result.all()}
