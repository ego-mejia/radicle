"""Reading a skill in passages and a question in words (RAD-209, ADR 0080)."""

from radicle.docket.services.skill_index import PASSAGE, SECTIONS, passages
from radicle.docket.services.skill_search import WHY, Entry, _by_words, _why, asked

SKILL = """---
name: review-prs
description: Reviews pull requests.
---

# Review PRs

Reads the diff of a pull request and says what breaks.

## Steps

```bash
# not a heading
git diff main
```

Read each file that changed and leave a comment.

## Short

Two words.
"""


def entry(name: str, about: str, text: str = "") -> Entry:
    return Entry(name, name, about, None, passages(name, about, "", text))


def test_a_skill_in_passages() -> None:
    found = passages("review-prs", "Reviews pull requests.", "Before merging", SKILL)
    assert found[:2] == ["review prs. Reviews pull requests.", "Before merging"]
    assert len(found) == 4, "the code and the two-word section are left out"
    assert found[3] == "Steps Read each file that changed and leave a comment."
    assert not any("name:" in p or "git diff" in p for p in found)
    long = "".join(f"## Part {n}\n\n{'word ' * 400}\n\n" for n in range(20))
    found = passages("long", "Long.", "", long)
    assert len(found) == SECTIONS + 2 and max(map(len, found)) <= PASSAGE


def test_a_skill_nobody_described_says_how_it_starts() -> None:
    assert passages("notes", "", "", SKILL)[0].startswith("notes. Review PRs Reads the diff")
    assert passages("notes", "") == ["notes.", ""]


def test_the_words_that_say_something() -> None:
    assert asked("un skill que revise PRs") == ["revise", "prs"]
    assert asked("Revisión de código, revisión") == ["revision", "de", "codigo"][::2]
    assert asked("skill") == ["skill"], "asked for nothing else, that is the word"
    assert asked("¿?") == []


def test_words_in_the_name_go_first() -> None:
    named = entry("review-prs", "Reads a diff.")
    told = entry("merge-helper", "Reviews what changed.")
    deep = entry("ship", "Publishes.", "# Before\n\nAsk someone for a review of it.\n")
    other = entry("draw", "Draws a diagram.")
    found = _by_words([other, deep, told, named], ["review"], every=False)
    assert [(e.name, at) for e, at in found] == [
        ("review-prs", 0),
        ("merge-helper", 0),
        ("ship", 2),
    ]
    both = _by_words([told, named], ["review", "diff"], every=True)
    assert [e.name for e, _ in both] == ["review-prs"]


def test_why_shows_where_the_words_are() -> None:
    assert _why("Reviews  a\ndiff.", ["diff"]) == "Reviews a diff."
    text = "intro " * 80 + "then it reviews the pull request " + "and more " * 60
    why = _why(text, ["review"])
    assert "reviews the pull request" in why and why[0] == why[-1] == "…" and len(why) <= WHY + 2
    assert _why("and more " * 60, ["nothing"]).startswith("and more")
