import re

from radicle.docket.core.skill_packs import KINDS, RISKS, about, catalog, find, pick
from radicle.docket.services.skill_packs import frontmatter
from radicle.docket.services.skills import MAX_FILES

HASH = re.compile(r"^[0-9a-f]{40}$")


def test_every_package_is_pinned_and_reviewed() -> None:
    found = catalog()
    assert found.reviewer and found.reviewed_at
    assert len({p.id for p in found.packs}) == len(found.packs) == 11
    for p in found.packs:
        assert HASH.match(p.commit), p.id
        assert p.license in ("MIT", "Apache-2.0") and set(p.about) == {"en", "es"}, p.id
        assert len({s.slug for s in p.skills}) == len(p.skills) > 0
        for s in p.skills:
            where = f"{p.id}/{s.slug}"
            assert s.kind in KINDS and s.risk in RISKS, where
            assert "SKILL.md" in s.files and len(s.files) <= MAX_FILES, where
            assert all(HASH.match(h) for h in s.files.values()), where
            assert not any(x.startswith("/") or ".." in x for x in s.files), where


def test_every_skill_of_a_package_says_what_it_does() -> None:
    for p in catalog().packs:
        for s in p.skills:
            said = about(p.id, s.slug)
            assert 20 <= len(said) <= 320, f"{p.id}/{s.slug}"
    assert about("nope", "nope") == ""


def test_the_catalog_was_picked_with_the_rules_updates_use() -> None:
    for p in catalog().packs:
        tree = {
            (f"{s.dir}/{path}" if s.dir else path): h
            for s in p.skills
            for path, h in s.files.items()
        }
        assert pick(p, tree) == {s.slug: (s.dir, s.files) for s in p.skills}, p.id


def test_only_authorized_testing_comes_turned_off() -> None:
    hunter = find("bughunter")
    assert hunter and hunter.off
    assert [p.id for p in catalog().packs if p.off] == ["bughunter"]
    assert find("nope") is None


def test_picks_skills_and_leaves_out_what_agents_do_not_read() -> None:
    pack = find("superpowers")
    assert pack
    tree = {
        "README.md": "1",
        "SKILL.md": "2",
        "skills/a/SKILL.md": "3",
        "skills/a/refs/x.md": "4",
        "skills/a/tests/x.md": "5",
        "skills/a/logo.png": "6",
        "tests/b/SKILL.md": "7",
    }
    assert pick(pack, tree) == {"a": ("skills/a", {"SKILL.md": "3", "refs/x.md": "4"})}


def test_reads_the_top_of_a_skill() -> None:
    text = (
        '---\nname: tdd\ndescription: "Red, \\"green\\": refactor"\nabout: |\n'
        "  Line one.\n  Line two.\ntools:\n  - Bash\nlicense: 'MIT'\n---\n# T\n"
    )
    head = frontmatter(text)
    assert head["description"] == 'Red, "green": refactor'
    assert head["about"] == "Line one. Line two." and head["license"] == "MIT"
    assert frontmatter("# No top") == {} and frontmatter("---\nname: x") == {}
