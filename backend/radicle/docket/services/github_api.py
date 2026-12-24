"""What Radicle asks GitHub, with the token of a connected repo (RAD-198, ADR 0067).

One fixed host, no redirects, and the token goes only in the header. Each failure says what to
do about it; its code is what a connection keeps when a reading fails."""

import re
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from dataclasses import dataclass
from datetime import UTC, datetime
from typing import Any
from urllib.parse import quote, urlsplit

import httpx

from radicle.platform.config import get_settings
from radicle.platform.errors import ProblemError

TIMEOUT = 20.0
PER_PAGE = 100
PAGES = 10  # of issues or branches in one reading; the next one goes on from there
FULL_NAME = re.compile(r"[A-Za-z0-9][A-Za-z0-9-]{0,38}/[A-Za-z0-9._-]{1,100}")
# Scopes of a classic token that open every repo of its owner.
BROAD_SCOPES = {"repo", "public_repo"}

# Replaced in tests.
transport: httpx.AsyncBaseTransport | None = None


def host() -> str:
    """Where people see it: api.github.com is github.com; GitHub Enterprise is its own host."""
    name = urlsplit(get_settings().github_api_url).hostname or ""
    return "github.com" if name == "api.github.com" else name


def full_name(url: str) -> str | None:
    """owner/repo when the URL is GitHub's: https, ssh:// or git@host:owner/repo."""
    found = re.fullmatch(
        rf"(?:https?://|ssh://(?:[\w.-]+@)?|[\w.-]+@){re.escape(host())}[:/]([^\s?#]+?)(?:\.git)?/?",
        url.strip(),
        re.IGNORECASE,
    )
    if found is None or not FULL_NAME.fullmatch(found[1]):
        return None
    return found[1]


class GitHubProblem(ProblemError):
    status = 409
    code = "github_failed"


@dataclass(frozen=True)
class Repo:
    id: int  # stays the same when the repo changes its name
    full_name: str
    private: bool
    default_branch: str


class GitHub:
    """The calls about one repository."""

    def __init__(self, client: httpx.AsyncClient, full_name: str) -> None:
        self.client, self.full_name = client, full_name

    async def _call(self, method: str, path: str, **kw: Any) -> httpx.Response:
        try:
            response = await self.client.request(method, path, **kw)
        except httpx.HTTPError:
            raise GitHubProblem(
                "GitHub didn't answer. Check this server's connection and try again.",
                status=503,
                code="github_unavailable",
            ) from None
        if response.status_code >= 300:
            raise _problem(response, self.full_name)
        return response

    async def get(self, path: str = "", **params: str | int) -> Any:
        return (await self._call("GET", f"/repos/{self.full_name}{path}", params=params)).json()

    async def repo(self) -> Repo:
        found = await self.get()
        return Repo(found["id"], found["full_name"], found["private"], found["default_branch"])

    async def owner_of_token(self) -> tuple[str, bool]:
        """Who the token belongs to, and whether it opens more than it should."""
        response = await self._call("GET", "/user")
        scopes = {s.strip() for s in response.headers.get("x-oauth-scopes", "").split(",")}
        return response.json()["login"], bool(scopes & BROAD_SCOPES)

    async def _pages(self, path: str, **params: str | int) -> AsyncIterator[list[dict[str, Any]]]:
        for page in range(1, PAGES + 1):
            found = await self.get(path, per_page=PER_PAGE, page=page, **params)
            yield found
            if len(found) < PER_PAGE:
                return

    async def open_issues(self) -> list[dict[str, Any]]:
        """Every open issue and pull request, and the last ones that closed."""
        found = [i async for page in self._pages("/issues", state="open") for i in page]
        closed = await self.get("/issues", state="closed", sort="updated", per_page=PER_PAGE)
        return [*found, *closed]

    async def issues_since(self, moment: datetime) -> list[dict[str, Any]]:
        """What changed from that moment on, oldest first."""
        since = moment.astimezone(UTC).strftime("%Y-%m-%dT%H:%M:%SZ")
        pages = self._pages("/issues", state="all", since=since, sort="updated", direction="asc")
        return [i async for page in pages for i in page]

    async def pulls(self) -> dict[int, dict[str, Any]]:
        """The pull requests that changed last, with their branches."""
        found = await self.get(
            "/pulls", state="all", sort="updated", direction="desc", per_page=PER_PAGE
        )
        return {p["number"]: p for p in found}

    async def pull(self, number: int) -> dict[str, Any]:
        found: dict[str, Any] = await self.get(f"/pulls/{number}")
        return found

    async def branches(self) -> dict[str, str]:
        pages = self._pages("/branches")
        return {b["name"]: b["commit"]["sha"] async for page in pages for b in page}

    async def compare(self, base: str, head: str) -> dict[str, Any]:
        """What `head` has that `base` doesn't: up to 250 commits and 300 files."""
        found: dict[str, Any] = await self.get(f"/compare/{quote(base)}...{quote(head)}")
        return found

    async def reviews(self, number: int) -> list[dict[str, Any]]:
        found: list[dict[str, Any]] = await self.get(f"/pulls/{number}/reviews", per_page=PER_PAGE)
        return found

    async def checks(self, sha: str) -> set[str]:
        """How the tests of a commit went, as GitHub Actions and other services tell. Each needs
        its own permission, and a token that doesn't have it knows nothing."""
        found: set[str] = set()
        try:
            status = await self.get(f"/commits/{sha}/status")
            found |= {s["state"] for s in status["statuses"]}
        except GitHubProblem as exc:
            _only_access(exc)
        try:
            runs = await self.get("/actions/runs", head_sha=sha, per_page=PER_PAGE)
            found |= {r["conclusion"] or "pending" for r in runs["workflow_runs"]}
        except GitHubProblem as exc:
            _only_access(exc)
        return found

    async def _post(self, path: str, **body: Any) -> httpx.Response:
        return await self._call("POST", f"/repos/{self.full_name}{path}", json=body)

    async def create_issue(self, title: str, body: str) -> dict[str, Any]:
        found: dict[str, Any] = (await self._post("/issues", title=title, body=body)).json()
        return found

    async def merge(self, *, into: str, branch: str) -> None:
        """Brings the commits of `branch` into another one."""
        await self._post("/merges", base=into, head=branch)

    async def create_pull(self, **body: Any) -> dict[str, Any]:
        found: dict[str, Any] = (await self._post("/pulls", **body)).json()
        return found


def _only_access(exc: GitHubProblem) -> None:
    if exc.code != "github_access":
        raise exc


def _reason(response: httpx.Response) -> str:
    """GitHub's own words, like "A pull request already exists for monica:feat/card."."""
    try:
        said = response.json()
        texts = [e["message"] for e in said.get("errors", []) if e.get("message")]
        return " ".join(texts or [said["message"]])[:300]
    except (ValueError, KeyError, TypeError, AttributeError):
        return "it didn't say why."


def _problem(response: httpx.Response, repo: str) -> GitHubProblem:
    status, headers = response.status_code, response.headers
    if status == 401:
        return GitHubProblem(
            "GitHub doesn't accept this token: it expired, was revoked or is incomplete. "
            "Create another one and paste it in the project's GitHub tab.",
            code="github_token",
        )
    limited = headers.get("x-ratelimit-remaining") == "0" or "retry-after" in headers
    if status == 429 or (status == 403 and limited):
        return GitHubProblem(
            "GitHub is limiting how much it answers. Radicle tries again on its own.",
            status=503,
            code="github_limited",
        )
    if status in (301, 307, 308):
        return GitHubProblem(
            f"{repo} has another name on GitHub now. Change its URL in the project's Context "
            "and connect it again.",
            code="github_moved",
        )
    if status in (403, 404):
        return GitHubProblem(
            f"This token can't do that in {repo}. Check that the repo exists and that the token "
            "includes it, with Issues in read and write, and Pull requests and Contents in read.",
            code="github_access",
        )
    if status == 409:
        return GitHubProblem(
            "GitHub can't do it by itself: the changes conflict. Resolve them in the branch and "
            "push.",
            code="github_conflict",
        )
    if status == 422:
        return GitHubProblem(f"GitHub said no: {_reason(response)}", code="github_refused")
    if status == 410:
        return GitHubProblem(
            f"{repo} has its issues turned off on GitHub.", code="github_no_issues"
        )
    return GitHubProblem(f"GitHub answered with an error ({status}). Try again in a while.")


@asynccontextmanager
async def github(token: str, full_name: str) -> AsyncIterator[GitHub]:
    headers = {
        "Authorization": f"Bearer {token}",
        "Accept": "application/vnd.github+json",
        "X-GitHub-Api-Version": "2022-11-28",
        "User-Agent": "Radicle",
    }
    async with httpx.AsyncClient(
        base_url=get_settings().github_api_url.rstrip("/"),
        transport=transport,
        timeout=TIMEOUT,
        follow_redirects=False,
        headers=headers,
    ) as client:
        yield GitHub(client, full_name)
