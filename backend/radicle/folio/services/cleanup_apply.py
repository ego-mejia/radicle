"""Making the changes of a cleanup plan, and undoing them (RAD-195, ADR 0077). Each one goes
through the same service as when a person does it, with that person's permissions."""

import uuid
from collections.abc import Awaitable, Callable
from typing import Any

from sqlalchemy.ext.asyncio import AsyncSession

from radicle.folio.db.models import FolioDraft, FolioNode, FolioSpace
from radicle.folio.services import (
    access,
    archive,
    copying,
    drafts,
    nodes,
    publishing,
    spaces,
    trash,
    versions,
)
from radicle.platform.db.models import User
from radicle.platform.errors import Conflict

type Step = dict[str, Any]
_ORDER = ("rename", "move", "merge", "archive", "trash")  # what leaves goes last


async def in_order(db: AsyncSession, changes: list[Step], wanted: set[int]) -> list[int]:
    """Names and places first; then what leaves, the pages inside before the one outside."""

    async def key(i: int) -> tuple[int, int, int]:
        node = await db.get(FolioNode, uuid.UUID(changes[i]["page"]))
        depth = len(await nodes.breadcrumbs(db, node)) if node else 0
        return _ORDER.index(changes[i]["action"]), -depth, i

    return [k[2] for k in sorted([await key(i) for i in wanted])]


async def _page(db: AsyncSession, user: User, node_id: str) -> FolioNode:
    return await nodes.get_node(db, user, uuid.UUID(node_id))


async def _space_key(db: AsyncSession, node: FolioNode) -> str:
    return (await db.get_one(FolioSpace, node.space_id)).key


async def make(db: AsyncSession, user: User, author: User, change: Step) -> Step:
    """Do it as `user`; returns what putting it back needs."""
    node = await _page(db, user, change["page"])
    action: str = change["action"]
    if action == "trash":
        await nodes.delete_node(db, user, node)
        return {}
    if action == "archive":
        await archive.archive(db, user, node)
        return {}
    if action == "move":
        before = {
            "space": await _space_key(db, node),
            "parent": str(node.parent_id) if node.parent_id else None,
        }
        await _place(db, user, node, change.get("space"), change["parent"])
        return before
    if action == "rename":
        before = {"title": node.title}
        await rename(db, user, author, node, change["title"])
        return before
    return await _merge(db, user, author, node, change)


async def _place(
    db: AsyncSession, user: User, node: FolioNode, space: str | None, parent: str | None
) -> None:
    where = uuid.UUID(parent) if parent else None
    if space and space != await _space_key(db, node):
        target = await spaces.get_space(db, user, space)
        await copying.move_to_space(db, user, node, target, parent_id=where)
    else:
        await nodes.move_node(db, user, node, parent_id=where)


async def rename(db: AsyncSession, user: User, author: User, node: FolioNode, title: str) -> None:
    """A published page's title is part of its version, so it gets a new one."""
    await access.require_edit(db, user, node)
    draft = await db.get(FolioDraft, node.id)
    if draft is not None and "title" in draft.metadata_:
        draft.metadata_ = draft.metadata_ | {"title": title}
    current = await publishing.current_version(db, node)
    if current is None:
        await nodes.update_node(db, user, node, nodes.NodeChanges(title=title))
        return
    old = node.title
    await publishing.create_version(
        db,
        node,
        author=author,
        approved_by=user if author.id != user.id else None,
        content_json=current.content_json,
        metadata=current.metadata_ | {"title": title},
        change_note=f"Renamed: {old} → {title}",
    )
    nodes.record(db, node, user, "renamed", old=old, new=title)


async def _merge(db: AsyncSession, user: User, author: User, node: FolioNode, change: Step) -> Step:
    into = await _page(db, user, change["into"])
    before: Step = {}
    if content := change.get("content"):
        await access.require_edit(db, user, into)
        current = await publishing.current_version(db, into)
        draft = await db.get(FolioDraft, into.id, populate_existing=True)
        if current is None:
            raise Conflict(f"'{into.title}' isn't published any more.", code="not_published")
        if draft is not None and draft.content_json != current.content_json:
            raise Conflict(
                f"'{into.title}' has changes nobody published yet. Publish or drop them, and "
                "merge by hand.",
                code="draft_pending",
            )
        await drafts.save_draft(db, user, into, content_json=content)
        version = await publishing.create_version(
            db,
            into,
            author=author,
            approved_by=user if author.id != user.id else None,
            content_json=content,
            metadata=current.metadata_,
            change_note=f"Merged: {node.title}",
        )
        before = {"version": current.number, "merged": version.number}
    await nodes.delete_node(db, user, node)
    node.merged_into = into.id
    nodes.record(db, node, user, "merged", into=str(into.id))
    await db.flush()
    return before


async def put_back(db: AsyncSession, user: User, change: Step) -> None:
    undo: dict[str, Callable[[AsyncSession, User, Step], Awaitable[None]]] = {
        "trash": _restore,
        "archive": _unarchive,
        "merge": _split,
        "move": _move_back,
        "rename": _rename_back,
    }
    await undo[change["action"]](db, user, change)


async def _restore(db: AsyncSession, user: User, change: Step) -> None:
    node = await db.get(FolioNode, uuid.UUID(change["page"]))
    if node is not None and node.deleted_at is None:
        return  # someone already did
    await trash.restore(db, user, uuid.UUID(change["page"]))


async def _unarchive(db: AsyncSession, user: User, change: Step) -> None:
    node = await _page(db, user, change["page"])
    if node.archived_at is not None:
        await archive.unarchive(db, user, node)


async def _split(db: AsyncSession, user: User, change: Step) -> None:
    await _restore(db, user, change)
    before = change["before"]
    if "version" not in before:
        return
    into = await _page(db, user, change["into"])
    current = await publishing.current_version(db, into)
    if current is not None and current.number == before["merged"]:
        await versions.restore(db, user, into, before["version"], change_note="Merge undone")


async def _move_back(db: AsyncSession, user: User, change: Step) -> None:
    node = await _page(db, user, change["page"])
    before = change["before"]
    if (str(node.parent_id) if node.parent_id else None) != change["parent"]:
        raise Conflict(f"'{node.title}' was moved again since; it stays there.", code="moved_since")
    await _place(db, user, node, before["space"], before["parent"])


async def _rename_back(db: AsyncSession, user: User, change: Step) -> None:
    node = await _page(db, user, change["page"])
    if node.title != change["title"]:
        raise Conflict(f"'{node.title}' was renamed again since; it stays.", code="renamed_since")
    await rename(db, user, user, node, change["before"]["title"])
