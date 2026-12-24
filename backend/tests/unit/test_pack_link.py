"""Which repository, branch and folder a pasted link points to (RAD-210, ADR 0081)."""

import asyncio

import httpx
import pytest

from radicle.docket.core.skill_packs import Pack, name_of, pick
from radicle.docket.services import pack_link, pack_source
from radicle.docket.services.pack_link import Place
from radicle.platform.errors import ProblemError
from tests.fake_github import FIRST, FakeGitHub


@pytest.fixture(autouse=True)
def github(monkeypatch: pytest.MonkeyPatch) -> FakeGitHub:
    fake = FakeGitHub()
    fake.branches = {"main": FIRST, "feat/x": FIRST, "feat/x/y": FIRST}
    monkeypatch.setattr(pack_source, "transport", httpx.MockTransport(fake))
    return fake


@pytest.mark.parametrize(
    ("url", "ref", "folder"),
    [
        ("https://github.com/monica/tools", "HEAD", ""),
        ("  http://www.github.com/monica/tools/  ", "HEAD", ""),
        ("github.com/monica/tools.git", "HEAD", ""),
        ("git@github.com:monica/tools.git", "HEAD", ""),
        ("monica/tools", "HEAD", ""),
        ("https://github.com/monica/tools?tab=readme-ov-file#install", "HEAD", ""),
        ("https://github.com/monica/tools/tree/main", "main", ""),
        ("https://github.com/monica/tools/tree/main/skills/", "main", "skills"),
        ("https://github.com/monica/tools/tree/main/my%20skills/a", "main", "my skills/a"),
        ("https://github.com/monica/tools/tree/feat/x/skills", "feat/x", "skills"),
        ("https://github.com/monica/tools/tree/feat/x/y/skills", "feat/x/y", "skills"),
        ("https://github.com/monica/tools/blob/main/skills/tdd/SKILL.md", "main", "skills/tdd"),
        ("https://github.com/monica/tools/blob/main/SKILL.md", "main", ""),
        (f"https://github.com/monica/tools/tree/{FIRST}/skills", FIRST, "skills"),
    ],
)
def test_understands_what_people_copy(url: str, ref: str, folder: str) -> None:
    assert asyncio.run(pack_link.place(url)) == Place("monica/tools", ref, folder)


@pytest.mark.parametrize(
    "url",
    [
        "tools",
        "https://gitlab.com/monica/tools",
        "https://github.com.evil.com/monica/tools",
        "https://evil.com/?u=github.com/monica/tools",
        "https://github.com/monica",
        "https://github.com/monica/tools/issues/4",
        "https://github.com/monica/..",
        "https://github.com/monica/tools/tree/main/../../x",
        "https://github.com/monica/tools/tree/main/%2e%2e/x",
        "https://github.com/monica/tools/tree/gone/skills",
        "file:///etc/passwd",
    ],
)
def test_anything_else_is_not_a_link(url: str) -> None:
    with pytest.raises(ProblemError) as failed:
        asyncio.run(pack_link.place(url))
    assert failed.value.code == "invalid_link"


def test_what_github_says_of_the_repository(github: FakeGitHub) -> None:
    said = asyncio.run(pack_link.about("monica/tools"))
    assert (said.repo, said.text, said.license) == ("monica/tools", "Tools for agents.", "MIT")
    github.about = {**github.about, "license": {"spdx_id": "NOASSERTION"}, "description": None}
    said = asyncio.run(pack_link.about("monica/tools"))
    assert said.license is None and said.text == ""


def test_the_picture_is_drawn_again(github: FakeGitHub) -> None:
    small = asyncio.run(pack_link.picture(7))
    assert small and small.startswith(b"\xff\xd8") and len(small) < 5_000
    for broken in (None, b"<svg/>", b"\0" * 2_000_000):
        github.picture = broken
        assert asyncio.run(pack_link.picture(7)) is None


def linked(folder: str = "") -> Pack:
    return Pack("x", "monica/My.Tools", "", "tools", None, {}, [], folder=folder, linked=True)


def test_picks_the_skills_of_the_folder() -> None:
    tree = {
        "README.md": "1",
        "skills/TDD Kit/SKILL.md": "2",
        "skills/TDD Kit/refs/x.md": "3",
        "skills/TDD Kit/logo.png": "4",
        "skills-old/scan/SKILL.md": "5",
        "more/scan/SKILL.md": "6",
    }
    tdd = ("skills/TDD Kit", {"SKILL.md": "2", "refs/x.md": "3"})
    assert pick(linked("skills"), tree) == {"tdd-kit": tdd}
    assert pick(linked("skills/TDD Kit"), tree) == {"tdd-kit": tdd}
    assert pick(linked(), tree) == {"tdd-kit": tdd, "scan": ("more/scan", {"SKILL.md": "6"})}
    assert pick(linked("docs"), tree) == {}


def test_a_repository_that_is_one_skill_leaves_its_site_out() -> None:
    tree = {"SKILL.md": "1", "references/a.md": "2", "site/index.html": "3", "package.json": "4"}
    assert pick(linked(), tree) == {"my-tools": ("", {"SKILL.md": "1", "references/a.md": "2"})}
    assert name_of("a/--Ñu--") == "u"
