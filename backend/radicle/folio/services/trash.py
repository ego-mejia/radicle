"""A space's trash (RAD-195, ADR 0077): what was deleted, until someone puts it back.
Radicle never empties it, so nothing deleted here is gone for good."""

import uuid
from dataclasses import dataclass

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from radicle.folio.db.models import FolioNode, FolioNodeEvent, FolioSpace
from radicle.folio.services import access, nodes, rag
from radicle.platform.db.models import User, utcnow
from radicle.platform.errors import NotFound


@dataclass(frozen=True)
class Trashed:
    node: FolioNode
    by: str | None
    into: FolioNode | None  # where its content went, if it was merged and you can see it


async def listing(db: AsyncSession, user: User, space: FolioSpace) -> list[Trashed]:
    """What you may put back in this space, the last deleted first."""
    rows = list(
        await db.scalars(
            select(FolioNode)
            .where(await access.trashed_nodes(db, user, space))
            .order_by(FolioNode.deleted_at.desc(), FolioNode.id)
        )
    )
    deleted = await db.execute(
        select(FolioNodeEvent.node_id, User.handle)
        .join(User, User.id == FolioNodeEvent.actor_id)
        .where(
            FolioNodeEvent.node_id.in_([n.id for n in rows]), FolioNodeEvent.event_type == "deleted"
        )
        .order_by(FolioNodeEvent.id)
    )
    who = {node_id: handle for node_id, handle in deleted.all()}  # the last one wins
    return [Trashed(n, who.get(n.id), await merged_into(db, user, n)) for n in rows]


async def merged_into(db: AsyncSession, user: User, node: FolioNode) -> FolioNode | None:
    """The page that kept this one's content, if you can see it."""
    if node.merged_into is None or not await access.can_view(db, user, node.merged_into):
        return None
    return await db.get(FolioNode, node.merged_into)


async def restore(db: AsyncSession, user: User, node_id: uuid.UUID) -> FolioNode:
    """Put a page back where it was, with everything under it; at the root of its space if
    what it was inside is in the trash too."""
    node = await db.get(FolioNode, node_id)
    space = await db.get(FolioSpace, node.space_id) if node else None
    found = space and await db.scalar(
        select(FolioNode.id).where(
            FolioNode.id == node_id, await access.trashed_nodes(db, user, space)
        )
    )
    if node is None or space is None or not found:
        raise NotFound(f"Page {node_id} is not in a trash you can see.", code="node_not_found")
    if any(p.deleted_at is not None for p in await nodes.breadcrumbs(db, node)):
        node.parent_id = None
        node.rank = await nodes._last_rank(db, space, None)
    node.deleted_at = node.merged_into = None
    node.updated_at = utcnow()
    nodes.record(db, node, user, "untrashed")
    await db.flush()
    await rag.schedule(db, await rag.subtree(db, node))
    return node
