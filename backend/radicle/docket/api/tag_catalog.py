"""A project's tag catalog: what each tag means and when it goes. Members read it;
project admins change the project's own entries (the template's are edited there)."""

from fastapi import APIRouter

from radicle.docket.api.schemas.tags import TagCatalogEntryOut, TagCatalogOut, TagCatalogPut
from radicle.docket.db.models import Project, User
from radicle.docket.services import tag_catalog as tags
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
