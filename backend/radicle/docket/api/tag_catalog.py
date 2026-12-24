"""A project's tag catalog: what each tag means and when it goes. Members read it;
project admins change the project's own entries (the template's are edited there)."""

from fastapi import APIRouter

from radicle.docket.api.schemas.tags import (
    TagCatalogEntryOut,
    TagCatalogOut,
    TagCatalogPut,
    TagCheckOut,
    TagDraft,
    TagRuleCheckOut,
    TagSuggestOut,
)
from radicle.docket.db.models import Project, User
from radicle.docket.services import tag_catalog as tags
from radicle.docket.services import tag_rules
from radicle.docket.services.access import project_access
from radicle.platform.api.deps import CurrentPrincipal, Db
from radicle.platform.services import audit

router = APIRouter(prefix="/projects/{key}/tag-catalog", tags=["tag catalog"])


async def catalog_out(db: Db, user: User, project: Project, catalog: tags.Catalog) -> TagCatalogOut:
    counts = await tags.ticket_counts(db, user, project)
    return TagCatalogOut(
        project=project.key,
        template=catalog.template,
        entries=[
            TagCatalogEntryOut(
                tag=e.tag,
                description=e.description,
                rules=list(e.rules),
                checked=[tag_rules.checkable(r) for r in e.rules],
                source=e.source,
                tickets=counts.get(e.tag, 0),
            )
            for e in catalog.entries
        ],
        own=catalog.own,
    )


@router.get("", response_model=TagCatalogOut)
async def get_tag_catalog(key: str, principal: CurrentPrincipal, db: Db) -> TagCatalogOut:
    """The template's entries plus the project's own, with how many tickets use each."""
    project = (await project_access(db, principal.user, key)).project
    return await catalog_out(db, principal.user, project, await tags.catalog(db, project))


@router.put("", response_model=TagCatalogOut)
async def put_tag_catalog(
    key: str, body: TagCatalogPut, principal: CurrentPrincipal, db: Db
) -> TagCatalogOut:
    """Replace the project's own entries, or merge an imported JSON into them. An own
    entry with a template tag replaces the template's in this project."""
    access = await project_access(
        db, principal.user, key, write=True, permission="project.settings"
    )
    project = access.project
    before = list(project.tag_catalog or [])
    catalog = await tags.set_own(db, project, body.entries, mode=body.mode)
    audit.record(
        db,
        principal.user,
        "project.tag_catalog",
        target_type="project",
        target_id=project.key,
        project_id=project.id,
        before={"entries": before},
        after={"entries": project.tag_catalog},
    )
    return await catalog_out(db, principal.user, project, catalog)


@router.post("/suggest", response_model=TagSuggestOut)
async def suggest_tags(
    key: str, body: TagDraft, principal: CurrentPrincipal, db: Db
) -> TagSuggestOut:
    """Tags whose rules the ticket meets, without a model: a rule written as an RQL
    condition (`estimate_hours <= 4`, `type = bug`, `title ~ error`) is checked; any
    other rule comes back unchecked, for whoever picks the tags to judge."""
    project = (await project_access(db, principal.user, key)).project
    catalog = await tags.catalog(db, project)
    draft = tag_rules.Draft(
        title=body.title,
        description=body.description_md,
        type=body.type.value if body.type else None,
        priority=body.priority.value if body.priority else None,
        area=body.area,
        estimate_hours=body.estimate_hours,
        tags=tuple(t.lstrip("#").lower() for t in body.tags),
    )
    checks = tag_rules.check(((e.tag, e.rules) for e in catalog.entries), draft)
    descriptions = {e.tag: e.description for e in catalog.entries}
    return TagSuggestOut(
        suggested=[c.tag for c in checks if c.suggested and c.tag not in draft.tags],
        tags=[
            TagCheckOut(
                tag=c.tag,
                description=descriptions[c.tag],
                suggested=c.suggested,
                rules=[
                    TagRuleCheckOut(text=r.text, checked=r.checked, holds=r.holds) for r in c.rules
                ],
            )
            for c in checks
        ],
    )
