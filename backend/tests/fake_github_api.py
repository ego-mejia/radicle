"""GitHub's API for one repository, monica/shop: what a connected repo asks (ADR 0067)."""

import json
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

    def pull(self, title: str, branch: str, **more: Any) -> int:
        number = self.issue(title, pull_request={"merged_at": None}, draft=False, **more)
        refs = {"head": {"ref": branch}, "base": {"ref": "main"}}
        self.pulls[number] = {"number": number, **refs}
        return number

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
        path, q = request.url.path.lower(), request.url.params
        if path == "/user":
            headers = {} if self.scopes is None else {"x-oauth-scopes": self.scopes}
            return httpx.Response(200, json={"login": "monica"}, headers=headers)
        if not path.startswith("/repos/monica/shop"):
            return httpx.Response(404, json={"message": "Not Found"})
        rest = path.removeprefix("/repos/monica/shop")
        if request.method == "POST":
            sent = json.loads(request.content)
            number = self.issue(sent["title"], body=sent["body"])
            return httpx.Response(201, json=self.issues[number])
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
        elif rest.startswith("/pulls/"):
            return httpx.Response(200, json=self.pulls[int(rest.removeprefix("/pulls/"))])
        else:
            found = [{"name": n, "commit": {"sha": s}} for n, s in self.branches.items()]
        size, page = int(q.get("per_page", 30)), int(q.get("page", 1))
        return httpx.Response(200, json=found[(page - 1) * size : page * size])
