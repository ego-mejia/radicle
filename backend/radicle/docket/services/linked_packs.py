"""Packages of skills added with a link to GitHub (RAD-210, ADR 0081). Someone pastes it, the
worker reads the repository at one commit and has each skill reviewed, and from there it is one
more package: nothing is installed until a person looks at it."""

import asyncio
import re
from dataclasses import asdict
from typing import Any

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from radicle.docket.core import skill_packs as catalog
from radicle.docket.core.skill_packs import Files, Pack, PackSkill
from radicle.docket.db.models import SkillPack, SkillPackLink, User
from radicle.docket.services import pack_link, pack_source, skill_review
from radicle.docket.services.pack_frontmatter import frontmatter
from radicle.docket.services.skills import MAX_BYTES, MAX_FILES
from radicle.platform.db.models.base import utcnow
from radicle.platform.errors import Conflict, NotFound, ProblemError
from radicle.platform.services import queue

JOB = "docket_read_skill_link"
MAX_SKILLS = 100
AT_ONCE = 4  # reviews: each one keeps a processor busy for some seconds
ABOUT = 300  # characters of a skill's description, as in the catalog


def pack_of(link: SkillPackLink) -> Pack:
    """The link as a package, without skills until it has been read."""
    data: dict[str, Any] = link.data or {}
    owner, _, name = link.repo.partition("/")
    return Pack(
        id=link.id,
        repo=link.repo,
        commit=str(data.get("commit", "")),
        name=owner if name == "skills" else name,  # many repositories are called just that
        license=data.get("license"),
        about={"en": str(data.get("about", ""))},
        skills=[PackSkill(**s) for s in data.get("skills", [])],
        ref=link.ref,
        folder=link.folder,
        linked=True,
    )


async def links(db: AsyncSession) -> list[SkillPackLink]:
    found = await db.scalars(select(SkillPackLink).order_by(SkillPackLink.read_at.desc()))
    return list(found)


async def _new_id(db: AsyncSession, place: pack_link.Place) -> str:
    """A name for its address: ego-mejia-skills, with the folder or the branch if it takes."""
    owner, _, name = place.repo.partition("/")
    parts = [owner, name, place.folder.rpartition("/")[2]]
    base = re.sub(r"[^a-z0-9]+", "-", "-".join(p for p in parts if p).lower()).strip("-")[:50]
    for n in range(1, 100):
        option = base if n == 1 else f"{base}-{n}"
        if catalog.find(option) is None and await db.get(SkillPackLink, option) is None:
            return option
    raise Conflict("There are too many packages of that repository.", code="skill_pack_known")


async def add(db: AsyncSession, by: User, url: str) -> str:
    """Asks for the repository to be read. The same link again reads it again, unless it is
    installed: that one is updated from its page. Returns the package's id."""
    place = await pack_link.place(url)
    link: SkillPackLink | None = await db.scalar(
        select(SkillPackLink).where(
            func.lower(SkillPackLink.repo) == place.repo.lower(),
            SkillPackLink.ref == place.ref,
            SkillPackLink.folder == place.folder,
        )
    )
    if link is not None:
        installed = await db.get(SkillPack, link.id)
        if installed is not None:
            return link.id
    else:
        link = SkillPackLink(
            id=await _new_id(db, place), repo=place.repo, ref=place.ref, folder=place.folder
        )
        db.add(link)
    link.url, link.added_by_id = url.strip(), by.id
    link.state, link.error, link.done, link.total, link.data = "reading", None, 0, 0, None
    link.read_at = utcnow()
    await db.flush()
    await queue.enqueue(db, JOB, queueing_lock=f"{JOB}:{link.id}", pack_id=link.id)
    return link.id


async def get_link(db: AsyncSession, pack_id: str) -> SkillPackLink:
    link = await db.get(SkillPackLink, pack_id)
    if link is None:
        raise NotFound(f"Nobody added '{pack_id}' with a link.", code="skill_pack_not_found")
    return link


async def remove(db: AsyncSession, pack_id: str) -> None:
    """Takes it off the list. One that is installed has to be uninstalled before."""
    link = await get_link(db, pack_id)
    if await db.get(SkillPack, pack_id):
        raise Conflict(
            f"{link.repo} is installed. Uninstall it first, then take it off the list.",
            code="skill_pack_installed",
        )
    await db.delete(link)
    await db.flush()


async def picture(db: AsyncSession, pack_id: str) -> bytes:
    await get_link(db, pack_id)
    found = await db.scalar(select(SkillPackLink.picture).where(SkillPackLink.id == pack_id))
    if found is None:
        raise NotFound("That package has no picture.", code="skill_pack_not_found")
    return found


def _fail(detail: str) -> Conflict:
    return Conflict(detail, code="skill_pack_unreadable")


def _texts(texts: dict[str, str], folder: str, files: Files) -> dict[str, str]:
    base = f"{folder}/" if folder else ""
    return {path: texts[base + path] for path in files if base + path in texts}


async def _read(db: AsyncSession, link: SkillPackLink) -> None:
    about = await pack_link.about(link.repo)
    link.repo = about.repo
    commit = await pack_source.latest(link.repo, link.ref)
    picked = catalog.pick(pack_of(link), await pack_source.tree(link.repo, commit))
    if not picked:
        raise _fail("There is no skill there: no folder has a SKILL.md. Paste another link.")
    if len(picked) > MAX_SKILLS:
        raise _fail(
            f"It has {len(picked)} skills and Radicle takes up to {MAX_SKILLS} from a link. "
            "Paste the link to one of its folders."
        )
    large = {slug for slug, (_, files) in picked.items() if len(files) > MAX_FILES}
    wanted = {
        (f"{folder}/{path}" if folder else path): sha
        for slug, (folder, files) in picked.items()
        if slug not in large
        for path, sha in files.items()
    }
    texts = await pack_source.download(link.repo, commit, wanted)
    mine = {slug: _texts(texts, *picked[slug]) for slug in picked if slug not in large}
    large |= {slug for slug, files in mine.items() if sum(map(len, files.values())) > MAX_BYTES}
    if large == set(picked):
        raise _fail(f"Its skills have over {MAX_FILES} files or {MAX_BYTES // 1000} KB each.")
    link.total = len(picked) - len(large)
    link.picture = await pack_link.picture(about.owner)
    await db.commit()

    gate = asyncio.Semaphore(AT_ONCE)

    async def one(slug: str) -> tuple[PackSkill, str | None]:
        folder, files = picked[slug]
        async with gate:
            said = await skill_review.review(mine[slug])
        head = frontmatter(mine[slug].get("SKILL.md", ""))
        what = " ".join(head.get("description", "").split())
        if len(what) > ABOUT:
            what = f"{what[:ABOUT].rsplit(' ', 1)[0]}…"
        skill = PackSkill(slug, folder, None, files, what, said.risk, said.found)
        return skill, said.reviewer

    done: list[tuple[PackSkill, str | None]] = []
    for task in asyncio.as_completed([one(slug) for slug in picked if slug not in large]):
        done.append(await task)
        link.done = len(done)
        await db.commit()
    link.data = {
        "commit": commit,
        "license": about.license,
        "about": about.text,
        "skills": [asdict(s) for s, _ in sorted(done, key=lambda d: d[0].slug)],
        "left_out": sorted(large),
    }
    link.reviewer = next((by for _, by in done if by), None)
    link.state, link.read_at = "ready", utcnow()


@queue.handler(JOB)
async def read_link(db: AsyncSession, pack_id: str, **_: Any) -> None:
    link = await db.get(SkillPackLink, pack_id)
    if link is None or link.state != "reading":
        return
    try:
        await _read(db, link)
    except ProblemError as failed:
        link.state, link.error = "failed", failed.detail
