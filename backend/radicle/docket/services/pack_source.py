"""Reads a public repository on GitHub at one commit (ADR 0066). Radicle asks GitHub only when
someone installs a package or looks for its changes, never on its own.

The hosts are fixed, redirects are not followed, and every file has to match its git hash,
so what arrives is what the commit has."""

import asyncio
import hashlib
import re
from urllib.parse import quote

import httpx

from radicle.docket.core.skill_packs import Files
from radicle.platform.errors import ProblemError

API = "https://api.github.com"
RAW = "https://raw.githubusercontent.com"
PICTURES = "https://avatars.githubusercontent.com"
TIMEOUT = 20.0
AT_ONCE = 12
MAX_FILE = 1_000_000
MAX_TOTAL = 12_000_000
_COMMIT = re.compile(r"^[0-9a-f]{40}$")

# Replaced in tests.
transport: httpx.AsyncBaseTransport | None = None


class SourceUnavailable(ProblemError):
    status = 503
    code = "github_unavailable"


def _client() -> httpx.AsyncClient:
    return httpx.AsyncClient(
        transport=transport,
        timeout=TIMEOUT,
        follow_redirects=False,
        headers={"User-Agent": "Radicle"},
        limits=httpx.Limits(max_connections=AT_ONCE),
    )


async def _get(client: httpx.AsyncClient, url: str, accept: str = "*/*") -> httpx.Response:
    try:
        response = await client.get(url, headers={"Accept": accept})
    except httpx.HTTPError:
        raise SourceUnavailable(
            "GitHub didn't answer. Check this computer's connection and try again."
        ) from None
    if response.status_code in (403, 429):
        raise SourceUnavailable("GitHub is limiting how much it answers. Try again in an hour.")
    if response.status_code != 200:
        raise SourceUnavailable(
            "GitHub doesn't have that repository or that commit any more. "
            "Open the package's link to see what happened to it."
        )
    return response


async def latest(repo: str, ref: str = "HEAD") -> str:
    """The commit the repository's main branch is at now, or another branch."""
    async with _client() as client:
        url = f"{API}/repos/{repo}/commits/{quote(ref)}"
        sha = (await _get(client, url, "application/vnd.github.sha")).text.strip()
    if not _COMMIT.match(sha):
        raise SourceUnavailable("GitHub answered something that is not a commit. Try again.")
    return sha


async def tree(repo: str, commit: str) -> Files:
    """Every file of the repository at that commit, with its git hash. No links."""
    async with _client() as client:
        data = (await _get(client, f"{API}/repos/{repo}/git/trees/{commit}?recursive=1")).json()
    if data.get("truncated"):
        raise SourceUnavailable("The repository is too large for GitHub to list its files.")
    return {
        str(x["path"]): str(x["sha"])
        for x in data["tree"]
        if x["type"] == "blob" and x["mode"] in ("100644", "100755")
    }


def _text(content: bytes, sha: str, path: str) -> str | None:
    """The file as text, or None when it is an image, a font or anything else that isn't."""
    if hashlib.sha1(b"blob %d\0" % len(content) + content).hexdigest() != sha:  # noqa: S324
        raise SourceUnavailable(f"{path} arrived different from the reviewed one. Try again.")
    if len(content) > MAX_FILE or b"\0" in content:
        return None
    try:
        return content.decode()
    except UnicodeDecodeError:
        return None


async def download(repo: str, commit: str, files: Files) -> dict[str, str]:
    """The text files of the repository, checked one by one. Paths are the repository's."""
    if not _COMMIT.match(commit):
        raise SourceUnavailable("A package is read at one commit, not at a branch.")
    gate = asyncio.Semaphore(AT_ONCE)
    out: dict[str, str] = {}
    total = 0

    async def one(client: httpx.AsyncClient, path: str, sha: str) -> None:
        nonlocal total
        async with gate:
            response = await _get(client, f"{RAW}/{repo}/{commit}/{quote(path)}")
        total += len(response.content)
        if total > MAX_TOTAL:
            raise SourceUnavailable("The package is larger than Radicle takes (12 MB).")
        text = _text(response.content, sha, path)
        if text is not None:
            out[path] = text

    try:
        async with _client() as client, asyncio.TaskGroup() as group:
            for path, sha in sorted(files.items()):
                group.create_task(one(client, path, sha))
    except ExceptionGroup as failed:
        raise failed.exceptions[0] from None
    return out
