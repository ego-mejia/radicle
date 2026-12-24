"""A GitHub with one repository, for the skill packages (ADR 0066)."""

import hashlib

import httpx
import pytest

from radicle.docket.core import skill_packs
from radicle.docket.services import pack_source

FIRST, SECOND = "a" * 40, "b" * 40


def skill(name: str, body: str = "Do it.") -> str:
    return f'---\nname: {name}\ndescription: "Says how: {name}."\n---\n\n# {name}\n\n{body}\n'


def sha(content: str | bytes) -> str:
    data = content.encode() if isinstance(content, str) else content
    return hashlib.sha1(b"blob %d\0" % len(data) + data).hexdigest()  # noqa: S324


class FakeGitHub:
    """`commits` maps a commit to its files; the newest one is `head`."""

    def __init__(self) -> None:
        self.commits: dict[str, dict[str, str | bytes]] = {
            FIRST: {
                "README.md": "# Tools",
                "skills/tdd/SKILL.md": skill("tdd"),
                "skills/tdd/references/red.md": "Red first.",
                "skills/scan/SKILL.md": skill("scan"),
                "skills/draft/SKILL.md": skill("draft"),
            }
        }
        self.head = FIRST
        self.asked: list[str] = []
        self.down = False

    def __call__(self, request: httpx.Request) -> httpx.Response:
        url = str(request.url)
        self.asked.append(url)
        if self.down:
            raise httpx.ConnectError("offline", request=request)
        if url == f"{pack_source.API}/repos/monica/tools/commits/HEAD":
            return httpx.Response(200, text=self.head)
        if url.startswith(f"{pack_source.API}/repos/monica/tools/git/trees/"):
            files = self.commits[url.split("/trees/")[1].split("?")[0]]
            tree = [
                {"path": p, "sha": sha(c), "type": "blob", "mode": "100644"}
                for p, c in files.items()
            ]
            link = {"path": "skills/tdd/link.md", "sha": "0" * 40, "type": "blob", "mode": "120000"}
            return httpx.Response(200, json={"tree": [*tree, link], "truncated": False})
        commit, _, path = url.removeprefix(f"{pack_source.RAW}/monica/tools/").partition("/")
        found = self.commits.get(commit, {}).get(path)
        return httpx.Response(404) if found is None else httpx.Response(200, content=found)

    def catalog(self) -> skill_packs.Catalog:
        """Two of its skills reviewed at the first commit: `scan` came out high."""
        files = self.commits[FIRST]
        hashes = {p: sha(c) for p, c in files.items()}
        pack = {
            "id": "tools",
            "repo": "monica/tools",
            "commit": FIRST,
            "name": "Tools",
            "license": "MIT",
            "about": {"en": "Tools.", "es": "Herramientas."},
            "ignore": ["skills/draft"],
            "skills": [
                {
                    "slug": "scan",
                    "description": "Finds secrets in a repository.",
                    "dir": "skills/scan",
                    "kind": "security",
                    "risk": "high",
                    "found": ["data_exfiltration"],
                    "files": {"SKILL.md": hashes["skills/scan/SKILL.md"]},
                },
                {
                    "slug": "tdd",
                    "description": "Writes the failing test first.",
                    "dir": "skills/tdd",
                    "kind": "code",
                    "files": {
                        "SKILL.md": hashes["skills/tdd/SKILL.md"],
                        "references/red.md": hashes["skills/tdd/references/red.md"],
                    },
                },
            ],
        }
        return skill_packs.read(
            {"reviewed_at": "2026-12-23", "reviewer": "SkillSpector", "packs": [pack]}
        )

    def install(self, monkeypatch: pytest.MonkeyPatch) -> "FakeGitHub":
        found = self.catalog()
        monkeypatch.setattr(pack_source, "transport", httpx.MockTransport(self))
        monkeypatch.setattr(skill_packs, "catalog", lambda: found)
        return self
