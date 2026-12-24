"""What a person rewrote in a text: the words that went and the ones that came (RAD-196)."""

import re
from dataclasses import dataclass
from difflib import SequenceMatcher

NOT_PROSE = re.compile(r"```.*?```|!\[[^\]]*\]\([^)]*\)|^\s*[-*] \[[ xX]\]", re.S | re.M)
MARK = re.compile(r"^(?:(?:#+|[-*+>]|\d+[.)])\s+)+")  # a heading, a list, a quote
SENTENCE = re.compile(r"(?<=[.!?])\s+|\n+")
LIKE = 0.35  # under this, a sentence is another one and not the same said better
JOIN = 2  # two changes this few words apart are one
TEXT_MAX = 240


@dataclass(frozen=True)
class Rewrite:
    before: str
    after: str  # empty when they only took it out
    sentence: str  # how the whole sentence reads now


def _sentences(text: str) -> list[str]:
    found = (MARK.sub("", s.strip()) for s in SENTENCE.split(NOT_PROSE.sub("", text)))
    return [s for s in found if re.search(r"\w", s)]


def _short(text: str) -> str:
    return text if len(text) <= TEXT_MAX else f"{text[:TEXT_MAX].rsplit(None, 1)[0]}…"


def _same_words(before: str, after: str) -> bool:
    """Only a number, a date or a link changed: that corrects a fact, not the writing."""
    plain = [re.sub(r"https?://\S+|[\d.,:/%-]+", "", t).split() for t in (before, after)]
    return plain[0] == plain[1]


def _words(before: str, after: str) -> list[Rewrite]:
    a, b = before.split(), after.split()
    spans: list[list[int]] = []
    was, now = ([w.strip(".,;:") for w in words] for words in (a, b))
    for op, i1, i2, j1, j2 in SequenceMatcher(None, was, now, autojunk=False).get_opcodes():
        if op == "equal":
            continue
        if spans and i1 - spans[-1][1] <= JOIN:
            spans[-1][1], spans[-1][3] = i2, j2
        else:
            spans.append([i1, i2, j1, j2])
    return [
        Rewrite(_short(" ".join(a[i1:i2])), _short(" ".join(b[j1:j2])), _short(after))
        for i1, i2, j1, j2 in spans
        if i1 < i2  # what they only added is new information
    ]


def rewrites(before: str, after: str, *, most: int = 6) -> list[Rewrite]:
    """The sentences that say the same in other words, and the ones that went. New sentences,
    code, pictures and checked boxes are not a correction of the writing."""
    old, new = _sentences(before), _sentences(after)
    out: list[Rewrite] = []
    for op, i1, i2, j1, j2 in SequenceMatcher(None, old, new, autojunk=False).get_opcodes():
        if op not in ("replace", "delete"):
            continue
        rest = new[j1:j2]
        alone = i2 - i1 == j2 - j1 == 1  # one for one, however different
        for sentence in old[i1:i2]:
            score, best = max(
                ((SequenceMatcher(None, sentence, s).ratio(), s) for s in rest), default=(0.0, "")
            )
            if score < LIKE and not alone:
                out.append(Rewrite(_short(sentence), "", ""))
                continue
            rest.remove(best)
            if not _same_words(sentence, best):
                out += _words(sentence, best)
    return out[:most]
