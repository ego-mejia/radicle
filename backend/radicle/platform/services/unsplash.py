"""Unsplash photos for covers (RAD-186, ADR 0060). Off until an instance admin saves the
access key in Admin, Integrations (encrypted at rest).

Unsplash's API guidelines: photos are hotlinked from images.unsplash.com, never copied;
picking one reports a download; each one credits its photographer and Unsplash, with
utm_source set to the app's name. Every call goes through safe_fetch, and the key only
ever goes to api.unsplash.com."""

import json
import re
from dataclasses import asdict, dataclass
from typing import Any
from urllib.parse import parse_qsl, quote, urlencode, urlsplit, urlunsplit

from sqlalchemy.ext.asyncio import AsyncSession

from radicle.platform import crypto
from radicle.platform.errors import Conflict, NotFound, ProblemError, ValidationFailed
from radicle.platform.services import safe_fetch
from radicle.platform.services.sso import get_setting, set_setting

KEY = "unsplash"
API_HOST = "api.unsplash.com"
IMAGES_HOST = "images.unsplash.com"
DEFAULT_APP = "radicle"
PER_PAGE = 12
QUERY_MAX = 100
PHOTO_ID = re.compile(r"^[A-Za-z0-9_-]{1,64}$")
APP_NAME = re.compile(r"^[A-Za-z0-9_-]{1,60}$")
USERNAME = re.compile(r"^[A-Za-z0-9_.-]{1,64}$")
COLOR = re.compile(r"^#[0-9A-Fa-f]{6}$")


class UnsplashOff(Conflict):
    code = "unsplash_off"


class UnsplashFailed(ProblemError):
    status = 502
    code = "unsplash_failed"


@dataclass(frozen=True)
class Config:
    access_key: str | None
    app_name: str

    @property
    def enabled(self) -> bool:
        return bool(self.access_key)

    def view(self) -> dict[str, Any]:
        """What Admin shows: never the key itself."""
        return {"enabled": self.enabled, "has_key": self.enabled, "app_name": self.app_name}


async def load(db: AsyncSession) -> Config:
    raw = await get_setting(db, KEY, {}) or {}
    key = raw.get("access_key")
    return Config(crypto.decrypt(key) if key else None, raw.get("app_name") or DEFAULT_APP)


async def save(db: AsyncSession, changes: dict[str, Any]) -> Config:
    """`access_key`: a new key, '' to remove it, absent to keep it. `app_name`: the name the
    app has on Unsplash, for the credit links."""
    raw = dict(await get_setting(db, KEY, {}) or {})
    if "app_name" in changes:
        name = (changes["app_name"] or "").strip() or DEFAULT_APP
        if not APP_NAME.match(name):
            raise ValidationFailed(
                "The app name takes letters, digits, dashes and underscores, as on Unsplash "
                "(e.g. radicle_docs).",
                errors=[{"field": "app_name", "message": "invalid"}],
            )
        raw["app_name"] = name
    if "access_key" in changes:
        key = (changes["access_key"] or "").strip()
        raw["access_key"] = crypto.encrypt(key) if key else None
    await set_setting(db, KEY, raw)
    return await load(db)


@dataclass(frozen=True)
class Photo:
    id: str
    description: str
    thumb_url: str
    url: str  # cover size, on images.unsplash.com
    color: str | None
    author: str
    author_url: str
    photo_url: str
    source_url: str

    def stored(self) -> dict[str, Any]:
        """What a cover keeps (ADR 0060): the choice and its credit, not the bytes."""
        return {k: v for k, v in asdict(self).items() if k != "thumb_url"}


async def _enabled(db: AsyncSession) -> Config:
    config = await load(db)
    if not config.enabled:
        raise UnsplashOff(
            "Unsplash is off. An instance admin turns it on in Admin, Integrations with "
            "the app's access key from unsplash.com/developers."
        )
    return config


async def _get(config: Config, url: str) -> Any:
    if urlsplit(url).scheme != "https" or urlsplit(url).hostname != API_HOST:
        raise UnsplashFailed(f"Radicle only sends the Unsplash key to {API_HOST}.")
    headers = {
        "Authorization": f"Client-ID {config.access_key}",
        "Accept-Version": "v1",
        "Accept": "application/json",
    }
    try:
        got = await safe_fetch.fetch(url, headers)
    except safe_fetch.Blocked as exc:
        raise UnsplashFailed(f"Unsplash could not be reached: {exc.detail}") from None
    if got.status == 401:
        raise UnsplashFailed(
            "Unsplash rejected the access key. An instance admin checks it in Admin, Integrations."
        )
    if got.status == 403:
        raise UnsplashFailed("Unsplash refused: its hourly limit is used up. Try again later.")
    if got.status == 404:
        raise NotFound("That Unsplash photo is gone. Search again.", code="unsplash_not_found")
    if got.status >= 400:
        raise UnsplashFailed(f"Unsplash answered HTTP {got.status}. Try again later.")
    try:
        return json.loads(got.text)
    except ValueError:
        raise UnsplashFailed("Unsplash answered something that is not JSON.") from None


def _sized(raw_url: str, width: int) -> str:
    """The photo at `width`, hotlinked; Unsplash resizes it and keeps its ixid."""
    parts = urlsplit(raw_url)
    if parts.scheme != "https" or parts.hostname != IMAGES_HOST:
        raise UnsplashFailed(f"Unsplash sent a photo outside {IMAGES_HOST}.")
    query = [(k, v) for k, v in parse_qsl(parts.query) if k not in {"w", "q", "fit", "auto"}]
    query += [("w", str(width)), ("q", "80"), ("fit", "max"), ("auto", "format")]
    return urlunsplit((parts.scheme, parts.netloc, parts.path, urlencode(query), ""))


def _photo(config: Config, raw: dict[str, Any]) -> Photo:
    try:
        photo_id, user = str(raw["id"]), raw["user"]
        username, raw_url = str(user["username"]), str(raw["urls"]["raw"])
        author = str(user.get("name") or username)
    except (KeyError, TypeError):
        raise UnsplashFailed("Unsplash answered in a shape Radicle does not know.") from None
    if not PHOTO_ID.match(photo_id) or not USERNAME.match(username):
        raise UnsplashFailed("Unsplash answered in a shape Radicle does not know.")
    utm = f"?utm_source={config.app_name}&utm_medium=referral"
    color = raw.get("color")
    return Photo(
        id=photo_id,
        description=str(raw.get("alt_description") or raw.get("description") or "")[:300],
        thumb_url=_sized(raw_url, 480),
        url=_sized(raw_url, 1920),
        color=color if isinstance(color, str) and COLOR.match(color) else None,
        author=author[:120],
        author_url=f"https://unsplash.com/@{quote(username)}{utm}",
        photo_url=f"https://unsplash.com/photos/{photo_id}{utm}",
        source_url=f"https://unsplash.com/{utm}",
    )


async def search(db: AsyncSession, query: str, page: int = 1) -> list[Photo]:
    """Landscape photos for `query`, PER_PAGE at a time, safe for work."""
    config = await _enabled(db)
    query = query.strip()
    if not query or len(query) > QUERY_MAX:
        raise ValidationFailed(
            f"Type what to look for, up to {QUERY_MAX} characters (e.g. mountains).",
            errors=[{"field": "q", "message": "invalid"}],
        )
    params = {
        "query": query,
        "page": page,
        "per_page": PER_PAGE,
        "orientation": "landscape",
        "content_filter": "high",
    }
    found = await _get(config, f"https://{API_HOST}/search/photos?{urlencode(params)}")
    results = found.get("results") if isinstance(found, dict) else None
    return [_photo(config, r) for r in results or [] if isinstance(r, dict)]


async def pick(db: AsyncSession, photo_id: str) -> Photo:
    """A photo chosen as a cover: Radicle reads it from Unsplash by its id (never from what
    the browser sends) and reports the download, as the guidelines ask."""
    config = await _enabled(db)
    if not PHOTO_ID.match(photo_id):
        raise ValidationFailed(
            "That is not an Unsplash photo id. Pick a photo from the search.",
            errors=[{"field": "unsplash_id", "message": "invalid"}],
        )
    raw = await _get(config, f"https://{API_HOST}/photos/{photo_id}")
    photo = _photo(config, raw if isinstance(raw, dict) else {})
    try:
        download = str(raw["links"]["download_location"])
    except (KeyError, TypeError):
        raise UnsplashFailed("Unsplash answered in a shape Radicle does not know.") from None
    await _get(config, download)
    return photo
