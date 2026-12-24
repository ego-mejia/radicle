"""What Radicle does, a card per feature for the Help page (RAD-184): what it is, how it is
used and a tour of the real screen. The tours are the ones of the usage guide. Someone who
finishes one sees its card marked."""

import json
from dataclasses import dataclass
from pathlib import Path
from typing import Any

from sqlalchemy.ext.asyncio import AsyncSession

from radicle.docket.db.models import User, UserPreferences
from radicle.docket.services.assistant import tours
from radicle.platform.errors import NotFound

SEEN = "help_seen"  # in the person's preferences: the keys of what they have seen
# Each one's key, the guide section whose tour it plays, who sees it and its texts.
FEATURES: list[dict[str, Any]] = json.loads(
    (Path(__file__).parent / "guide" / "features.json").read_text(encoding="utf-8")
)


@dataclass(frozen=True)
class Feature:
    key: str
    title: str
    what: str
    how: str
    seen: bool
    tour: list[tours.Step]


async def _seen(db: AsyncSession, user: User) -> list[str]:
    row = await db.get(UserPreferences, user.id)
    return list(row.prefs.get(SEEN, [])) if row else []


async def list_features(db: AsyncSession, user: User, lang: str) -> list[Feature]:
    """In the order someone new would use them. What only an instance admin can do is left
    out for the rest."""
    seen = await _seen(db, user)
    return [
        Feature(
            key=f["key"],
            **f[lang],
            seen=f["key"] in seen,
            tour=tours.guide_tour(f["guide"], lang),
        )
        for f in FEATURES
        if user.is_instance_admin or not f.get("admin")
    ]


async def mark_seen(db: AsyncSession, user: User, key: str) -> None:
    keys = [f["key"] for f in FEATURES]
    if key not in keys:
        raise NotFound(f"There is no feature '{key}' in Help. Features: {', '.join(keys)}.")
    row = await db.get(UserPreferences, user.id, with_for_update=True)
    if row is None:
        row = UserPreferences(user_id=user.id, prefs={})
        db.add(row)
    seen = row.prefs.get(SEEN, [])
    if key not in seen:
        row.prefs = {**row.prefs, SEEN: [*seen, key]}
    await db.flush()
