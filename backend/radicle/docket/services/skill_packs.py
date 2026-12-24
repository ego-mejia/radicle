"""Packages of skills: installed from their public repository at one commit, and
removed whole (ADR 0066)."""

import json
import re
from collections.abc import Iterable
from dataclasses import dataclass, field

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from radicle.docket.core import skill_packs as catalog
from radicle.docket.core.skill_packs import Files, Pack
from radicle.docket.db.models import Skill, SkillPack, SkillVersion, User, UserKind
from radicle.docket.services import pack_source, skills
from radicle.docket.services.skills import SkillView
from radicle.platform.errors import Conflict, NotFound, ValidationFailed


@dataclass(frozen=True)
class PackView:
    pack: Pack
    installed: SkillPack | None
    skills: list[SkillView] = field(default_factory=list)


def _pack(pack_id: str) -> Pack:
    pack = catalog.find(pack_id)
    if pack is None:
        raise NotFound(
            f"No package '{pack_id}'. GET /api/v1/skill-packs lists them.",
            code="skill_pack_not_found",
        )
    return pack


async def list_packs(db: AsyncSession) -> list[PackView]:
    installed = {p.id: p for p in await db.scalars(select(SkillPack))}
    mine: dict[str, list[SkillView]] = {}
    for view in await skills.list_skills(db) if installed else []:
        if view.skill.pack_id:
            mine.setdefault(view.skill.pack_id, []).append(view)
    return [PackView(p, installed.get(p.id), mine.get(p.id, [])) for p in catalog.catalog().packs]


async def get_pack(db: AsyncSession, pack_id: str) -> PackView:
    _pack(pack_id)
    return next(v for v in await list_packs(db) if v.pack.id == pack_id)


async def _installed(db: AsyncSession, pack_id: str) -> tuple[PackView, SkillPack]:
    view = await get_pack(db, pack_id)
    if view.installed is None:
        raise Conflict(f"{view.pack.name} is not installed.", code="skill_pack_not_installed")
    return view, view.installed


_KEY = re.compile(r"^([A-Za-z_-]+):[ \t]*(.*)$")


def frontmatter(text: str) -> dict[str, str]:
    """The texts at the top of a SKILL.md: plain, quoted, or a block after | or >."""
    if not text.startswith("---\n") or (end := text.find("\n---", 4)) == -1:
        return {}
    out: dict[str, str] = {}
    block: str | None = None
    for line in text[4:end].splitlines():
        if block and (line.startswith(" ") or not line.strip()):
            out[block] = f"{out[block]} {line.strip()}".strip()
        elif found := _KEY.match(line):
            key, value = found[1], found[2].strip()
            block = key if value[:1] in ("|", ">") or not value else None
            if value.startswith('"'):
                try:
                    value = str(json.loads(value))
                except ValueError:
                    value = value.strip('"')
            out[key] = "" if block else value.strip("'")
        else:
            block = None
    return out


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


async def install(
    db: AsyncSession, by: User, pack_id: str, only: list[str] | None = None
) -> PackView:
    """Downloads the package at its reviewed commit, or the skills of it that aren't here yet. A
    person who administers the instance leaves it approved, since choosing it is their decision;
    anything else waits in To approve. What SkillSpector marks high arrives turned off."""
    view = await get_pack(db, pack_id)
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
