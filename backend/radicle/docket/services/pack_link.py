"""Reads a link to GitHub that someone pasted (ADR 0081): which repository, branch and folder it
points to, and what GitHub says of the repository."""

import io
import re
from dataclasses import dataclass
from urllib.parse import quote, unquote

import httpx
from PIL import Image, UnidentifiedImageError

from radicle.docket.services import pack_source
from radicle.docket.services.pack_source import API, PICTURES
from radicle.platform.errors import ValidationFailed

PICTURE = 96  # pixels, twice what the page shows
_LINK = re.compile(
    r"^(?:(?:https?://)?(?:www\.)?github\.com/|git@github\.com:)?"
    r"(?P<owner>[A-Za-z0-9][A-Za-z0-9-]{0,38})/(?P<name>[A-Za-z0-9._-]{1,100}?)(?:\.git)?"
    r"(?:/(?P<view>tree|blob)/(?P<rest>[^?#]+))?/?(?:[?#].*)?$"
)
_COMMIT = re.compile(r"^[0-9a-f]{40}$")


@dataclass(frozen=True)
class Place:
    repo: str
    ref: str  # a branch, a tag or a commit; HEAD for the main branch
    folder: str  # empty for the whole repository


@dataclass(frozen=True)
class About:
    repo: str  # as GitHub writes it
    text: str
    license: str | None  # its SPDX name; None when there is none or GitHub doesn't know it
    owner: int


def _wrong(detail: str) -> ValidationFailed:
    errors = [{"field": "url", "message": "not a GitHub link"}]
    return ValidationFailed(detail, code="invalid_link", errors=errors)


async def _branch(client: httpx.AsyncClient, repo: str, rest: str) -> str:
    """The branch or tag a link's path starts with: feat/x/skills may be the branch feat/x."""
    first = rest.split("/")[0]
    if _COMMIT.match(first):
        return first
    for kind in ("heads", "tags"):
        url = f"{API}/repos/{repo}/git/matching-refs/{kind}/{quote(first)}"
        found = (await pack_source._get(client, url)).json()
        names = [str(r["ref"]).removeprefix(f"refs/{kind}/") for r in found]
        mine = [n for n in names if rest == n or rest.startswith(f"{n}/")]
        if mine:
            return max(mine, key=len)
    raise _wrong(f"{repo} has no branch or tag '{first}'. Copy the link again from GitHub.")


async def place(url: str) -> Place:
    """Takes github.com/owner/name, with /tree/branch/folder or /blob/branch/folder/SKILL.md, and
    owner/name alone."""
    link = _LINK.match(url.strip())
    if link is None or link["name"] in (".", ".."):
        raise _wrong(
            "Paste a link to a public repository on GitHub, or to a folder in it, such as "
            "https://github.com/mattpocock/skills/tree/main/skills"
        )
    repo, rest = f"{link['owner']}/{link['name']}", unquote(link["rest"] or "").strip("/")
    if not rest:
        return Place(repo, "HEAD", "")
    if any(part in ("", ".", "..") for part in rest.split("/")):
        raise _wrong("That link has a folder GitHub can't have. Copy it again from GitHub.")
    async with pack_source._client() as client:
        ref = await _branch(client, repo, rest)
    folder = rest[len(ref) :].strip("/")
    if link["view"] == "blob":
        folder = folder.rpartition("/")[0]
    return Place(repo, ref, folder)


async def about(repo: str) -> About:
    async with pack_source._client() as client:
        data = (await pack_source._get(client, f"{API}/repos/{repo}")).json()
    spdx = (data.get("license") or {}).get("spdx_id")
    return About(
        repo=str(data["full_name"]),
        text=" ".join(str(data.get("description") or "").split())[:300],
        license=None if spdx in (None, "NOASSERTION") else str(spdx),
        owner=int(data["owner"]["id"]),
    )


async def picture(owner: int) -> bytes | None:
    """The owner's picture on GitHub, small and drawn again here. None if it can't be read: the
    package works the same without it."""
    try:
        async with pack_source._client() as client:
            url = f"{PICTURES}/u/{owner}?s={PICTURE}&v=4"
            content = (await pack_source._get(client, url)).content
        if len(content) > pack_source.MAX_FILE:
            return None
        out = io.BytesIO()
        with Image.open(io.BytesIO(content), formats=("PNG", "JPEG", "GIF", "WEBP")) as image:
            image.thumbnail((PICTURE, PICTURE))
            image.convert("RGB").save(out, "JPEG", quality=85)
        return out.getvalue()
    except (pack_source.SourceUnavailable, UnidentifiedImageError, OSError, ValueError):
        return None
