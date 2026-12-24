"""Blocks of the UI kit another app fills in the project's gallery (RAD-202, RAD-204): the
gallery is Docket's, and a visual lives in Docs. The app registers how at startup."""

from collections.abc import Awaitable, Callable
from dataclasses import dataclass
from typing import Any

from sqlalchemy.ext.asyncio import AsyncSession

from radicle.platform.db.models import User


@dataclass(frozen=True)
class Asked:
    """Whose data to fill the block with, and in what language."""

    user: User
    project_key: str
    project_name: str
    lang: str


@dataclass(frozen=True)
class Filled:
    tool: str  # the MCP tool that draws it in the chat
    prompt: str
    data: dict[str, Any] | None  # None: nothing to draw it with yet


Filler = Callable[[AsyncSession, Asked], Awaitable[Filled]]
_fillers: dict[str, Filler] = {}


def register(block: str, filler: Filler) -> None:
    _fillers[block] = filler


async def fill(db: AsyncSession, block: str, asked: Asked) -> Filled | None:
    """None when no app fills that block."""
    filler = _fillers.get(block)
    return await filler(db, asked) if filler else None
