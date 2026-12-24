"""Per-person UI preferences: theme, language, shortcuts and density."""

from typing import Any

from sqlalchemy.ext.asyncio import AsyncSession

from radicle.docket.db.models import User, UserPreferences
from radicle.platform.errors import ValidationFailed

DEFAULTS: dict[str, Any] = {
    "theme": "system",
    "language": None,
    "shortcuts": True,
    "density": "comfortable",
}
CHOICES: dict[str, tuple[Any, ...]] = {
    "theme": ("system", "light", "dark"),
    "language": (None, "en", "es"),
    "shortcuts": (True, False),
    "density": ("comfortable", "compact"),
}


def _shown(prefs: dict[str, Any]) -> dict[str, Any]:
    """Without what other parts of the app keep there, like what you have seen in Help."""
    return {**DEFAULTS, **{k: v for k, v in prefs.items() if k in CHOICES}}


async def get_preferences(db: AsyncSession, user: User) -> dict[str, Any]:
    row = await db.get(UserPreferences, user.id)
    return _shown(row.prefs if row else {})


async def update_preferences(
    db: AsyncSession, user: User, changes: dict[str, Any]
) -> dict[str, Any]:
    for key, value in changes.items():
        if key not in CHOICES:
            raise ValidationFailed(
                f"Unknown preference '{key}'. Preferences: {', '.join(CHOICES)}.",
                errors=[{"field": key, "message": "unknown"}],
            )
        if value not in CHOICES[key]:
            options = ", ".join(str(v).lower() if v is not None else "null" for v in CHOICES[key])
            raise ValidationFailed(
                f"{key} must be one of: {options}.", errors=[{"field": key, "message": "invalid"}]
            )
    row = await db.get(UserPreferences, user.id)
    if row is None:
        row = UserPreferences(user_id=user.id, prefs={})
        db.add(row)
    row.prefs = {**row.prefs, **changes}
    await db.flush()
    return _shown(row.prefs)
