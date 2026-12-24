"""Packages of skills: installed from their public repository at one commit, updated through
To approve, and removed whole (ADR 0066)."""

import hashlib
from collections.abc import Iterable
from dataclasses import dataclass, field
from typing import Literal

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from radicle.docket.core import skill_packs as catalog
from radicle.docket.core.skill_packs import Files, Pack, PackSkill
from radicle.docket.db.models import (
    Skill,
    SkillPack,
    SkillPackLink,
    SkillStatus,
    SkillVersion,
    User,
    UserKind,
)
from radicle.docket.services import linked_packs, pack_source, skills
from radicle.docket.services.pack_frontmatter import frontmatter
from radicle.docket.services.skills import SkillView
from radicle.platform.errors import Conflict, NotFound, ValidationFailed

Action = Literal["new", "changed", "gone"]
Doubt = Literal["license", "unreviewed", "findings"]


@dataclass(frozen=True)
class PackView:
    pack: Pack
    installed: SkillPack | None
    skills: list[SkillView] = field(default_factory=list)
    link: SkillPackLink | None = None  # how it was added, when it was with a link


@dataclass(frozen=True)
class Change:
    slug: str  # the skill's name in the repository
    action: Action
    files: list[str]  # the ones that are new, different or gone


@dataclass(frozen=True)
class Changes:
    commit: str
    since: str
    skills: list[Change]


async def list_packs(db: AsyncSession) -> list[PackView]:
    """The ones someone added with a link first, then the catalog's."""
    installed = {p.id: p for p in await db.scalars(select(SkillPack))}
    mine: dict[str, list[SkillView]] = {}
    for view in await skills.list_skills(db) if installed else []:
        if view.skill.pack_id:
            mine.setdefault(view.skill.pack_id, []).append(view)
    added = [(linked_packs.pack_of(link), link) for link in await linked_packs.links(db)]
    return [
        PackView(p, installed.get(p.id), mine.get(p.id, []), link)
        for p, link in [*added, *((p, None) for p in catalog.catalog().packs)]
    ]


async def get_pack(db: AsyncSession, pack_id: str) -> PackView:
    view = next((v for v in await list_packs(db) if v.pack.id == pack_id), None)
    if view is None:
        raise NotFound(
            f"No package '{pack_id}'. GET /api/v1/skill-packs lists them.",
            code="skill_pack_not_found",
        )
    return view


async def _installed(db: AsyncSession, pack_id: str) -> tuple[PackView, SkillPack]:
    view = await get_pack(db, pack_id)
    if view.installed is None:
        raise Conflict(f"{view.pack.name} is not installed.", code="skill_pack_not_installed")
    return view, view.installed


async def _free_slug(db: AsyncSession, pack: Pack, slug: str) -> str:
    """Its own name, or with the package's before when another skill has it."""
    for option in (slug, f"{pack.id}-{slug}"[:60].rstrip("-")):
        if not await db.scalar(select(func.count()).where(Skill.slug == option)):
            return option
    raise Conflict(
        f"There are already skills called {slug} and {pack.id}-{slug}. Rename one of them.",
        code="duplicate_skill",
    )


def _rows(files: Iterable[str], folder: str, texts: dict[str, str]) -> list[dict[str, str]]:
    base = f"{folder}/" if folder else ""
    return [{"path": p, "content": texts[base + p]} for p in files if base + p in texts]


async def _texts(pack: Pack, commit: str, picked: dict[str, tuple[str, Files]]) -> dict[str, str]:
    wanted = {
        (f"{folder}/{path}" if folder else path): sha
        for folder, files in picked.values()
        for path, sha in files.items()
    }
    return await pack_source.download(pack.repo, commit, wanted)


async def _add(
    db: AsyncSession,
    by: User,
    pack: Pack,
    commit: str,
    slug: str,
    files: list[dict[str, str]],
    *,
    allowed: bool,
) -> SkillVersion:
    """One more skill of the package, with its v1 in review."""
    head = frontmatter(next((f["content"] for f in files if f["path"] == "SKILL.md"), ""))
    view = await skills.create_skill(
        db,
        by,
        slug=await _free_slug(db, pack, slug),
        name=head.get("name") or slug,
        description=head.get("description", ""),
        when_to_use="",
        project=None,
        files=files,
    )
    known = next((s for s in pack.skills if s.slug == slug), None)
    skill, version = view.skill, view.versions[0]
    skill.pack_id, skill.pack_slug, skill.allowed = pack.id, slug, allowed
    skill.kind = known.kind if known else None
    version.commit, version.note = commit, f"commit {commit[:7]}"
    return await skills.submit(db, version)


def doubts(view: PackView, chosen: Iterable[PackSkill]) -> list[Doubt]:
    """What someone has to look at before installing a package added with a link: Radicle's own
    were looked at before they entered the catalog."""
    if view.link is None:
        return []
    risks = {s.risk for s in chosen}
    found: dict[Doubt, bool] = {
        "license": view.pack.license is None,
        "unreviewed": not risks.isdisjoint(catalog.UNSURE),
        "findings": bool(risks & {"medium", "high", "critical"}),
    }
    return [doubt for doubt, there in found.items() if there]


def _ask(view: PackView, chosen: list[PackSkill]) -> None:
    found = doubts(view, chosen)
    if not found:
        return
    risky = [s.slug for s in chosen if s.risk in ("medium", "high", "critical")]
    say = {
        "license": "it has no license Radicle knows",
        "unreviewed": "not all of it was reviewed",
        "findings": f"the review found something in {', '.join(risky[:5])}",
    }
    raise Conflict(
        f"Look at {view.pack.repo} first: {'; '.join(say[d] for d in found)}. "
        "If a person decides to install it anyway, send accept: true.",
        code="skill_pack_needs_ok",
        errors=[{"field": "accept", "message": d} for d in found],
    )


async def install(
    db: AsyncSession,
    by: User,
    pack_id: str,
    only: list[str] | None = None,
    *,
    accept: bool = False,
) -> PackView:
    """Downloads the package at its reviewed commit, or the skills of it that aren't here yet. A
    person who administers the instance leaves it approved, since choosing it is their decision;
    anything else waits in To approve. What SkillSpector marks high arrives turned off."""
    view = await get_pack(db, pack_id)
    if view.link and view.link.state != "ready":
        raise Conflict(
            f"Radicle hasn't read {view.pack.repo} yet. Open its page to see how it goes.",
            code="skill_pack_not_ready",
        )
    pack, here = view.pack, {v.skill.pack_slug for v in view.skills}
    known = {s.slug: s for s in pack.skills}
    if unknown := sorted(set(only or []) - set(known)):
        raise ValidationFailed(
            f"{pack.name} has no skill {unknown[0]}.",
            code="invalid_skill",
            errors=[{"field": "skills", "message": "not in the package"}],
        )
    chosen = [s for s in pack.skills if (only is None or s.slug in only) and s.slug not in here]
    if not chosen and view.installed and (only is None or only):
        raise Conflict(f"{pack.name} is already installed.", code="skill_pack_installed")
    if not chosen:
        raise ValidationFailed("Choose at least one skill.", code="invalid_skill")
    if not accept:
        _ask(view, chosen)
    texts = await _texts(pack, pack.commit, {s.slug: (s.dir, s.files) for s in chosen})
    if view.installed:
        view.installed.commit = pack.commit  # so the next look compares the added ones too
    else:
        db.add(SkillPack(id=pack.id, repo=pack.repo, commit=pack.commit, installed_by_id=by.id))
    await db.flush()
    for s in chosen:
        version = await _add(
            db,
            by,
            pack,
            pack.commit,
            s.slug,
            _rows(s.files, s.dir, texts),
            allowed=not (pack.off or s.risky),
        )
        if by.kind is UserKind.human:
            await skills.decide(db, version, by, approve=True)
    return await get_pack(db, pack.id)


def _hash(content: str) -> str:
    data = content.encode()
    return hashlib.sha1(b"blob %d\0" % len(data) + data).hexdigest()  # noqa: S324


def _from_pack(view: SkillView) -> Files:
    """The files the skill has from the package, without what someone wrote here on top."""
    kept = (v for v in view.versions if v.commit and v.status is not SkillStatus.rejected)
    version = next(kept, None)
    return {str(f["path"]): _hash(str(f["content"])) for f in version.files} if version else {}


def _compare(view: PackView, picked: dict[str, tuple[str, Files]]) -> list[Change]:
    mine = {v.skill.pack_slug: _from_pack(v) for v in view.skills}
    offered = {s.slug for s in view.pack.skills}
    out: list[Change] = []
    for slug, (_, files) in picked.items():
        if slug in mine:
            had = mine[slug]
            paths = sorted(p for p in had.keys() | files.keys() if had.get(p) != files.get(p))
            if paths:
                out.append(Change(slug, "changed", paths))
        elif slug not in offered:  # one of the catalog that isn't here was left out on purpose
            out.append(Change(slug, "new", sorted(files)))
    out += [Change(s, "gone", []) for s in sorted(str(m) for m in mine) if s not in picked]
    return out


async def _look(
    db: AsyncSession, pack_id: str
) -> tuple[PackView, SkillPack, Changes, dict[str, tuple[str, Files]]]:
    view, installed = await _installed(db, pack_id)
    commit = await pack_source.latest(view.pack.repo, view.pack.ref)
    if commit == installed.commit:
        return view, installed, Changes(commit, installed.commit, []), {}
    picked = catalog.pick(view.pack, await pack_source.tree(view.pack.repo, commit))
    return view, installed, Changes(commit, installed.commit, _compare(view, picked)), picked


async def changes(db: AsyncSession, pack_id: str) -> Changes:
    """What the repository has now that the installed package doesn't. Writes nothing."""
    return (await _look(db, pack_id))[2]


async def update(db: AsyncSession, by: User, pack_id: str, commit: str) -> Changes:
    """Sends what changed to To approve; agents keep the approved versions until then. A skill
    that is new in the package arrives turned off, and one that is gone stays here."""
    view, installed, found, picked = await _look(db, pack_id)
    if commit != found.commit:
        raise Conflict(
            "The repository changed again. Look at its changes once more before updating.",
            code="skill_pack_moved",
        )
    todo = {c.slug: picked[c.slug] for c in found.skills if c.action != "gone"}
    texts = await _texts(view.pack, commit, todo) if todo else {}
    mine = {v.skill.pack_slug: v for v in view.skills}
    for slug, (folder, files) in todo.items():
        rows = _rows(sorted(files), folder, texts)
        if slug in mine:
            await skills.propose_commit(db, mine[slug], by, rows, commit)
        else:
            await _add(db, by, view.pack, commit, slug, rows, allowed=False)
    installed.commit = commit
    await db.flush()
    return found


async def uninstall(db: AsyncSession, pack_id: str) -> list[str]:
    """Removes the package with its skills, their versions and who loads them."""
    view, installed = await _installed(db, pack_id)
    gone = [v.skill.slug for v in view.skills]
    for v in view.skills:
        await db.delete(v.skill)
    await db.flush()
    await db.delete(installed)
    await db.flush()
    return gone
