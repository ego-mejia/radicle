"""Reading the skills behind a link to GitHub (RAD-210, ADR 0081), before anyone installs them."""

import pytest
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from radicle.docket.db.models import SkillPackLink, User
from radicle.docket.services import linked_packs, skill_review
from radicle.docket.services.skill_review import Review
from tests.conftest import Actor, run_jobs
from tests.fake_github import FIRST, FakeGitHub, skill

LINK = "https://github.com/monica/tools/tree/main/skills"
AT_COMMIT = f"https://github.com/monica/tools/tree/{FIRST}/skills"


@pytest.fixture(autouse=True)
def github(monkeypatch: pytest.MonkeyPatch) -> FakeGitHub:
    async def review(_: dict[str, str]) -> Review:
        return Review("low", [], "SkillSpector 2.4.1")

    monkeypatch.setattr(skill_review, "review", review)
    fake = FakeGitHub().install(monkeypatch)
    fake.branches = {"main": FIRST}
    return fake


async def read(db: AsyncSession, url: str = LINK) -> SkillPackLink:
    by = (await db.scalars(select(User).where(User.is_instance_admin))).first()
    assert by
    pack_id = await linked_packs.add(db, by, url)
    assert "docket_read_skill_link" in await run_jobs(db)
    return await linked_packs.get_link(db, pack_id)


async def test_keeps_what_the_repository_has_at_that_commit(admin: Actor, db: AsyncSession) -> None:
    link = await read(db)
    assert (link.state, link.done, link.total, link.error) == ("ready", 3, 3, None)
    pack = linked_packs.pack_of(link)
    assert (pack.name, pack.commit, pack.license) == ("tools", FIRST, "MIT")
    assert [s.slug for s in pack.skills] == ["draft", "scan", "tdd"]
    assert pack.skills[2].description == "Says how: tdd." and len(pack.skills[2].files) == 2
    assert link.reviewer == "SkillSpector 2.4.1"


async def test_cuts_a_long_description_at_a_word(
    admin: Actor, db: AsyncSession, github: FakeGitHub
) -> None:
    long = "---\ndescription: " + "word " * 100 + "\n---\n# tdd"
    github.commits[FIRST]["skills/tdd/SKILL.md"] = long
    said = linked_packs.pack_of(await read(db)).skills[2].description
    assert said.endswith("word…") and len(said) <= linked_packs.ABOUT


async def test_too_many_skills_or_too_large(
    admin: Actor, db: AsyncSession, github: FakeGitHub, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setattr(linked_packs, "MAX_SKILLS", 2)
    assert "It has 3 skills" in str((await read(db)).error)
    monkeypatch.setattr(linked_packs, "MAX_SKILLS", 3)
    # The large ones stay out, and the rest is read.
    monkeypatch.setattr(linked_packs, "MAX_FILES", 1)
    github.commits[FIRST]["skills/scan/SKILL.md"] = skill("scan", "Look. " * 100)
    monkeypatch.setattr(linked_packs, "MAX_BYTES", 300)
    link = await read(db)
    assert (link.state, link.total) == ("ready", 1)
    assert link.data and link.data["left_out"] == ["scan", "tdd"]
    assert [s.slug for s in linked_packs.pack_of(link).skills] == ["draft"]
    monkeypatch.setattr(linked_packs, "MAX_BYTES", 10)
    link = await read(db)
    assert link.state == "failed" and "over 1 files" in str(link.error)


async def test_two_links_never_share_a_name(admin: Actor, db: AsyncSession) -> None:
    ids = [(await read(db, url)).id for url in (LINK, "monica/tools", AT_COMMIT, LINK)]
    assert ids[:3] == ["monica-tools-skills", "monica-tools", "monica-tools-skills-2"]
    assert ids[3] == ids[0]


def test_one_called_skills_takes_its_owners_name() -> None:
    link = SkillPackLink(id="x", url="", repo="monica/skills", ref="HEAD", folder="", state="ready")
    assert linked_packs.pack_of(link).name == "monica"
