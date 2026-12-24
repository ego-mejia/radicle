"""GitHub's API for one repository, monica/shop: what a connected repo asks (ADR 0067)."""

import json
from datetime import UTC, datetime
from typing import Any

import httpx
import pytest

from radicle.docket.services import github_api

TOKEN = "github_pat_" + "a" * 40
API = "https://api.github.com"


def when(minute: int) -> str:
    return f"2026-12-24T10:{minute:02d}:00Z"


class FakeGitHubAPI:
    def __init__(self) -> None:
        self.issues: dict[int, dict[str, Any]] = {}
        self.pulls: dict[int, dict[str, Any]] = {}
        self.branches = {"main": "a" * 40}
        self.id = 1
        self.private = True
        self.scopes: str | None = None  # only classic tokens have them
        self.fails: httpx.Response | None = None
        self.down = False
        self.asked: list[str] = []
        self.clock = 0
        self.commits: dict[str, dict[str, Any]] = {}
        self.reviews: dict[int, list[tuple[str, str]]] = {}
        self.checks: dict[str, list[str | None]] = {}  # of a commit, how its runs ended
        self.read_only = False

    def install(self, monkeypatch: pytest.MonkeyPatch) -> "FakeGitHubAPI":
        monkeypatch.setattr(github_api, "transport", httpx.MockTransport(self))
        return self

    def tick(self) -> str:
        self.clock += 1
        return when(self.clock)

    def issue(self, title: str, **more: Any) -> int:
        number, now = len(self.issues) + 1, self.tick()
        self.issues[number] = {
            "number": number,
            "title": title,
            "body": "",
            "state": "open",
            "html_url": f"https://github.com/monica/shop/issues/{number}",
            "user": {"login": "monica"},
            "labels": [],
            "created_at": now,
            "updated_at": now,
            "closed_at": None,
            **more,
        }
        return number

    def pull(self, title: str, branch: str, base: str = "main", **more: Any) -> int:
        number = self.issue(title, pull_request={"merged_at": None}, draft=False, **more)
        refs = {"head": {"ref": branch}, "base": {"ref": base}}
        self.pulls[number] = {"number": number, **refs}
        return number

    # --- commits -----------------------------------------------------------------------------

    def commit(
        self, branch: str, message: str, *merged: str, base: str = "main", lines: int = 10
    ) -> str:
        """A push to a branch, which starts at `base`; `merged` are the branches it brings."""
        sha = f"{len(self.commits) + 1:040x}"
        parents = [self.branches.get(branch) or self.branches[base]]
        self.commits[sha] = {
            "sha": sha,
            "commit": {
                "message": message,
                "author": {"name": "Mónica"},
                "committer": {"date": datetime.now(UTC).isoformat()},
            },
            "author": {"login": "monica"},
            "parents": [{"sha": p} for p in [*parents, *(self.branches[m] for m in merged)]],
            "lines": lines,
        }
        self.branches[branch] = sha
        return sha

    def _reach(self, sha: str) -> dict[str, Any]:
        """Every commit under one, oldest first."""
        if sha not in self.commits:
            return {}
        found: dict[str, Any] = {}
        for parent in self.commits[sha]["parents"]:
            found |= self._reach(parent["sha"])
        return found | {sha: self.commits[sha]}

    def _compare(self, base: str, head: str) -> httpx.Response:
        if base not in self.branches or head not in self.branches:
            return httpx.Response(404, json={"message": "Not Found"})
        old, new = (self._reach(self.branches[b]) for b in (base, head))
        commits = [c for sha, c in sorted(new.items()) if sha not in old]
        found = {
            "ahead_by": len(commits),
            "behind_by": len([sha for sha in old if sha not in new]),
            "commits": commits,
            "files": [{"additions": c["lines"], "deletions": 1} for c in commits],
        }
        return httpx.Response(200, json=found)

    def _posts(self, path: str, sent: dict[str, Any]) -> httpx.Response:
        if path == "/issues":
            number = self.issue(sent["title"], body=sent["body"])
            return httpx.Response(201, json=self.issues[number])
        if self.read_only:
            return httpx.Response(403, json={"message": "Resource not accessible"})
        if path == "/merges":
            self.commit(sent["base"], f"Merge {sent['head']} into {sent['base']}", sent["head"])
            return httpx.Response(201, json={})
        if any(self.pulls[n]["head"]["ref"] == sent["head"] for n in self.pulls):
            errors = [{"message": f"A pull request already exists for monica:{sent['head']}."}]
            return httpx.Response(422, json={"message": "Validation Failed", "errors": errors})
        number = self.pull(sent["title"], sent["head"], base=sent["base"], body=sent["body"])
        self.issues[number]["draft"] = sent["draft"]
        raw = {k: v for k, v in self.issues[number].items() if k != "pull_request"}
        return httpx.Response(201, json=raw | self.pulls[number])

    def _pull(self, number: int) -> dict[str, Any]:
        pull = self.pulls[number]
        sha = self.branches.get(pull["head"]["ref"], "")
        size = {"additions": 40, "deletions": 4, "mergeable_state": pull.get("mergeable", "clean")}
        return pull | size | {"head": pull["head"] | {"sha": sha}}

    def _about(self, rest: str, q: httpx.QueryParams) -> httpx.Response | None:
        """What is asked of a branch, a commit or one pull request."""
        found: Any
        if rest.startswith("/compare/"):
            base, _, head = rest.removeprefix("/compare/").partition("...")
            return self._compare(base, head)
        if rest.endswith("/reviews"):
            number = int(rest.split("/")[2])
            found = [{"user": {"login": w}, "state": s} for w, s in self.reviews.get(number, [])]
        elif rest.startswith("/pulls/"):
            found = self._pull(int(rest.removeprefix("/pulls/")))
        elif rest.startswith("/commits/"):
            found = {"statuses": []}
        elif rest == "/actions/runs":
            runs = self.checks.get(q["head_sha"], [])
            found = {"workflow_runs": [{"conclusion": c} for c in runs]}
        else:
            return None
        return httpx.Response(200, json=found)

    def change(self, number: int, **fields: Any) -> None:
        self.issues[number].update(fields, updated_at=self.tick())

    def close(self, number: int, *, merged: bool = False) -> None:
        now = when(self.clock + 1)
        self.change(number, state="closed", closed_at=now)
        if merged:
            self.issues[number]["pull_request"] = {"merged_at": now}

    def _issues(self, q: httpx.QueryParams) -> list[dict[str, Any]]:
        found = [i for i in self.issues.values() if q.get("state") in (None, "all", i["state"])]
        if since := q.get("since"):
            # GitHub's own answer to the first second of 1970 is nothing.
            found = [] if since.startswith("1970-01-01") else found
            found = [i for i in found if i["updated_at"] >= since]
        found.sort(key=lambda i: i["updated_at"], reverse=q.get("direction") != "asc")
        return found

    def __call__(self, request: httpx.Request) -> httpx.Response:
        self.asked.append(f"{request.method} {request.url.raw_path.decode()}")
        assert str(request.url).startswith(API)
        if self.down:
            raise httpx.ConnectError("offline", request=request)
        if request.headers["authorization"] != f"Bearer {TOKEN}":
            return httpx.Response(401, json={"message": "Bad credentials"})
        if self.fails is not None:
            return self.fails
        path, q = request.url.path, request.url.params
        if path == "/user":
            headers = {} if self.scopes is None else {"x-oauth-scopes": self.scopes}
            return httpx.Response(200, json={"login": "monica"}, headers=headers)
        if not path.lower().startswith("/repos/monica/shop"):
            return httpx.Response(404, json={"message": "Not Found"})
        rest = path[len("/repos/monica/shop") :]
        if request.method == "POST":
            return self._posts(rest, json.loads(request.content))
        if (about := self._about(rest, q)) is not None:
            return about
        found: Any
        if rest == "":
            found = {
                "id": self.id,
                "full_name": "monica/shop",
                "private": self.private,
                "default_branch": "main",
            }
            return httpx.Response(200, json=found)
        if rest == "/issues":
            found = self._issues(q)
        elif rest == "/pulls":
            recent = sorted(self.pulls, key=lambda n: self.issues[n]["updated_at"], reverse=True)
            found = [self.pulls[n] for n in recent]
        else:
            found = [{"name": n, "commit": {"sha": s}} for n, s in self.branches.items()]
        size, page = int(q.get("per_page", 30)), int(q.get("page", 1))
        return httpx.Response(200, json=found[(page - 1) * size : page * size])
