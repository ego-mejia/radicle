"""The skill packages Radicle offers (ADR 0066): public repositories, each one pinned to a
commit, with the exact files of every skill and what SkillSpector said about them.

`skill_packs.json` has one skill per line so a new pin reads well in a diff. A file's value is
its git blob hash: what is downloaded has to match what was reviewed."""

import json
import re
from collections.abc import Iterable, Mapping
from dataclasses import dataclass, field
from fnmatch import fnmatch
from functools import cache
from pathlib import Path
from typing import Any

KINDS = ("code", "write", "visual", "security", "data", "plan")
RISKS = ("low", "medium", "high", "critical")
# Only in packages added from a link: nobody checked it, or the review found little but could not
# get to the end.
UNREVIEWED, PARTIAL = UNSURE = ("unknown", "partial")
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
    kind: str | None
    files: Files
    description: str = ""  # its author's words, shortened, to choose it before installing it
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
    license: str | None
    about: dict[str, str]  # by language
    skills: list[PackSkill]
    off: bool = False  # installed with every skill turned off
    needs: dict[str, str] | None = None  # what the author's guide installs apart
    only: list[str] = field(default_factory=list)  # what a repository that is one skill keeps
    ignore: list[str] = field(default_factory=list)  # folders with skills that aren't offered
    # Only in packages added from a link (ADR 0081): the branch and the folder it points to.
    ref: str = "HEAD"
    folder: str = ""
    linked: bool = False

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


def _json(name: str) -> Any:
    return json.loads(Path(__file__).with_name(name).read_text(encoding="utf-8"))


@cache
def catalog() -> Catalog:
    data, about = _json("skill_packs.json"), _json("skill_about.json")
    for p in data["packs"]:
        for s in p["skills"]:
            s["description"] = about.get(p["id"], {}).get(s["slug"], "")
    return read(data)


def find(pack_id: str) -> Pack | None:
    return next((p for p in catalog().packs if p.id == pack_id), None)


def _kept(path: str) -> bool:
    return not any(fnmatch(f"/{path}", pattern) for pattern in SKIP)


def _under(path: str, folders: Iterable[str]) -> bool:
    return any(path == f or path.startswith(f"{f.rstrip('/')}/") for f in folders)


# What a repository that is one skill keeps, by the Agent Skills layout.
ONE_SKILL = ["SKILL.md", "references", "scripts", "assets"]


def name_of(folder: str) -> str:
    """A folder's name as the slug of a skill."""
    return re.sub(r"[^a-z0-9]+", "-", folder.rpartition("/")[2].lower()).strip("-")[:60].strip("-")


def pick_linked(pack: Pack, tree: Files) -> dict[str, tuple[str, Files]]:
    """The skills under the folder a link points to: that folder when it is one skill, or each
    folder inside with a SKILL.md."""
    base = f"{pack.folder}/" if pack.folder else ""
    if f"{base}SKILL.md" in tree:
        mine = {p[len(base) :]: h for p, h in tree.items() if p.startswith(base)}
        # A whole repository also has what is not the skill: its site, its tests, its build.
        files = {p: h for p, h in mine.items() if (base or _under(p, ONE_SKILL)) and _kept(p)}
        return {name_of(pack.folder or pack.repo): (pack.folder, files)}
    under = {p: h for p, h in tree.items() if p.startswith(base)}
    out: dict[str, tuple[str, Files]] = {}
    for folder, files in _folders(under, []):
        if slug := name_of(folder):
            out.setdefault(slug, (folder, files))
    return out


def _folders(tree: Files, ignore: list[str]) -> Iterable[tuple[str, Files]]:
    for path in sorted(tree):
        folder, _, name = path.rpartition("/")
        if name != "SKILL.md" or not folder or not _kept(path) or _under(folder, ignore):
            continue
        inside = {p[len(folder) + 1 :]: h for p, h in tree.items() if p.startswith(f"{folder}/")}
        slug = folder.rpartition("/")[2]
        yield folder, {p: h for p, h in inside.items() if _kept(f"{slug}/{p}")}


def pick(pack: Pack, tree: Files) -> dict[str, tuple[str, Files]]:
    """The skills of a repository's tree, with the same rules as the catalog's: a folder with a
    SKILL.md each, or the whole repository when it is one skill. slug -> (folder, files)."""
    if pack.linked:
        return pick_linked(pack, tree)
    if pack.only:
        slug = pack.skills[0].slug
        return {slug: ("", {p: h for p, h in tree.items() if _under(p, pack.only) and _kept(p)})}
    out: dict[str, tuple[str, Files]] = {}
    for folder, files in _folders(tree, pack.ignore):
        out.setdefault(folder.rpartition("/")[2], (folder, files))
    return out
