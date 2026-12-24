"""The skill packages Radicle offers (ADR 0066): public repositories, each one pinned to a
commit, with the exact files of every skill and what SkillSpector said about them.

`skill_packs.json` has one skill per line so a new pin reads well in a diff. A file's value is
its git blob hash: what is downloaded has to match what was reviewed."""

import json
from collections.abc import Iterable, Mapping
from dataclasses import dataclass, field
from fnmatch import fnmatch
from functools import cache
from pathlib import Path
from typing import Any

KINDS = ("code", "write", "visual", "security", "data", "plan")
RISKS = ("low", "medium", "high", "critical")
# Not part of what an agent reads: the author's build templates, tests, and what isn't text.
SKIP = (
    *("*.tmpl", "*/test/*", "*/tests/*", "*.test.*", "*/evals/*", "*/lab/*", "*/fixtures/*"),
    *(f"*.{x}" for x in ("png", "jpg", "jpeg", "gif", "webp", "ico", "pdf", "zip", "gz")),
    *(f"*.{x}" for x in ("woff", "woff2", "ttf", "otf", "mp3", "mp4", "wasm", "pyc")),
)

Files = dict[str, str]  # path inside the skill -> git blob hash


@dataclass(frozen=True)
class PackSkill:
    slug: str
    dir: str  # where it is in the repository; empty when the repository is the skill
    kind: str
    files: Files
    risk: str = "low"
    found: list[str] = field(default_factory=list)  # the kinds of finding, most severe first

    @property
    def risky(self) -> bool:
        return self.risk in ("high", "critical")


@dataclass(frozen=True)
class Pack:
    id: str
    repo: str
    commit: str
    name: str
    license: str
    about: dict[str, str]  # by language
    skills: list[PackSkill]
    off: bool = False  # installed with every skill turned off
    needs: dict[str, str] | None = None  # what the author's guide installs apart
    only: list[str] = field(default_factory=list)  # what a repository that is one skill keeps
    ignore: list[str] = field(default_factory=list)  # folders with skills that aren't offered

    @property
    def owner(self) -> str:
        return self.repo.split("/")[0]


@dataclass(frozen=True)
class Catalog:
    reviewed_at: str
    reviewer: str
    packs: list[Pack]


def read(data: Mapping[str, Any]) -> Catalog:
    packs = [Pack(**{**p, "skills": [PackSkill(**s) for s in p["skills"]]}) for p in data["packs"]]
    return Catalog(data["reviewed_at"], data["reviewer"], packs)


@cache
def catalog() -> Catalog:
    text = Path(__file__).with_name("skill_packs.json").read_text(encoding="utf-8")
    return read(json.loads(text))


@cache
def _abouts() -> dict[str, dict[str, str]]:
    text = Path(__file__).with_name("skill_about.json").read_text(encoding="utf-8")
    found: dict[str, dict[str, str]] = json.loads(text)
    return found


def about(pack_id: str, slug: str) -> str:
    """What a skill of a package does, in its author's words and shortened, to find it before
    installing it (ADR 0080)."""
    return _abouts().get(pack_id, {}).get(slug, "")


def find(pack_id: str) -> Pack | None:
    return next((p for p in catalog().packs if p.id == pack_id), None)


def _kept(path: str) -> bool:
    return not any(fnmatch(f"/{path}", pattern) for pattern in SKIP)


def _under(path: str, folders: Iterable[str]) -> bool:
    return any(path == f or path.startswith(f"{f.rstrip('/')}/") for f in folders)


def pick(pack: Pack, tree: Files) -> dict[str, tuple[str, Files]]:
    """The skills of a repository's tree, with the same rules as the catalog's: a folder with a
    SKILL.md each, or the whole repository when it is one skill. slug -> (folder, files)."""
    if pack.only:
        slug = pack.skills[0].slug
        return {slug: ("", {p: h for p, h in tree.items() if _under(p, pack.only) and _kept(p)})}
    out: dict[str, tuple[str, Files]] = {}
    for path in sorted(tree):
        folder, _, name = path.rpartition("/")
        if name != "SKILL.md" or not folder or not _kept(path) or _under(folder, pack.ignore):
            continue
        inside = {p[len(folder) + 1 :]: h for p, h in tree.items() if p.startswith(f"{folder}/")}
        slug = folder.rpartition("/")[2]
        out.setdefault(slug, (folder, {p: h for p, h in inside.items() if _kept(f"{slug}/{p}")}))
    return out
