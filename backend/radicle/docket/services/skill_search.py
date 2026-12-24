"""Finding a skill by what it does (RAD-209, ADR 0080): the ones here and the ones of the
packages, installed or not. By meaning with the local search model, if there is one, and always
by words. Nothing leaves this computer."""

import re
import unicodedata
from collections import defaultdict
from dataclasses import dataclass

from pgvector.sqlalchemy import Vector
from sqlalchemy import Float, cast, select
from sqlalchemy.ext.asyncio import AsyncSession

from radicle.docket.core import skill_packs as catalog
from radicle.docket.core.skill_packs import Pack, PackSkill
from radicle.docket.db.models import SkillVector
from radicle.docket.services import skill_index, skills
from radicle.docket.services.skills import SkillView
from radicle.platform.services import embeddings
from radicle.platform.services.embedder import EmbedderUnavailable

RRF_K = 60  # as in the search of Docs
WHY = 200  # characters of the passage that explains a result
# Words that say "I am looking for a skill", not which one.
EMPTY = frozenset(
    "a al algo and con como de del do does el en for haga hace hacer help i la las lo los me mi "
    "my of para por que quiero se skill skills su that the this to un una want which with "
    "y".split()
)
WEIGHTS = {"name": 3, "about": 2, "rest": 1}


@dataclass(frozen=True)
class Entry:
    """A skill to find, with the texts that say what it does: first its name and description."""

    ref: str
    name: str
    about: str
    kind: str | None
    passages: list[str]
    here: SkillView | None = None
    pack: Pack | None = None
    offer: PackSkill | None = None  # how the package has it, when it is not installed


@dataclass(frozen=True)
class Hit:
    entry: Entry
    why: str  # the passage that looks most like the question
    words: list[str]  # the ones of the question it says
    likeness: float | None  # to the question, from the local model


@dataclass(frozen=True)
class Found:
    items: list[Hit]
    by_meaning: bool  # false: no search model, or it did not answer
    indexing: bool  # some skills are still on their way to the index


async def entries(db: AsyncSession) -> list[Entry]:
    views = await skills.list_skills(db)
    out = []
    for view in views:
        s, version = view.skill, view.approved or view.latest
        files = version.files if version else []
        text = next((str(f["content"]) for f in files if f["path"] == "SKILL.md"), "")
        pack = catalog.find(s.pack_id) if s.pack_id else None
        passages = skill_index.passages(s.name, s.description, s.when_to_use, text)
        # Installing one keeps its ref, so it is still found while its new text is read.
        ref = f"{s.pack_id}/{s.pack_slug}" if s.pack_id else s.slug
        out.append(Entry(ref, s.name, s.description, s.kind, passages, view, pack))
    here = {(v.skill.pack_id, v.skill.pack_slug) for v in views}
    for pack in catalog.catalog().packs:
        for offer in pack.skills:
            if (pack.id, offer.slug) in here:
                continue
            about = catalog.about(pack.id, offer.slug)
            passages = skill_index.passages(offer.slug, about)
            ref = f"{pack.id}/{offer.slug}"
            entry = Entry(ref, offer.slug, about, offer.kind, passages, None, pack, offer)
            out.append(entry)
    return out


def _words(text: str) -> list[str]:
    plain = unicodedata.normalize("NFKD", text.lower())
    return re.findall(r"[a-z0-9]+", "".join(c for c in plain if not unicodedata.combining(c)))


def asked(q: str) -> list[str]:
    """The words of a question that say something: 'skill que revise PRs' is revise and prs."""
    said = [w for w in _words(q) if len(w) > 1]
    return list(dict.fromkeys(w for w in said if w not in EMPTY)) or said


def _like(word: str, other: str) -> bool:
    """The same word, or the same start: review, reviews and reviewer."""
    short, long = sorted((word, other), key=len)
    return short == long or (len(short) >= 4 and long.startswith(short))


def _said(word: str, text: list[str]) -> bool:
    return any(_like(word, x) for x in text)


def _by_words(all_: list[Entry], words: list[str], *, every: bool) -> list[tuple[Entry, int]]:
    """The ones that say the words, best first, each with the passage that says more of them.
    With `every`, all of them in one passage: here and there they mean something else."""
    found = []
    for entry in all_:
        name, about = _words(entry.name), _words(entry.about)
        rest = [_words(p) for p in entry.passages]
        score = 0
        for word in words:
            score += WEIGHTS["name"] * _said(word, name) + WEIGHTS["about"] * _said(word, about)
            score += WEIGHTS["rest"] * any(_said(word, said) for said in rest)
        said_in = [sum(_said(w, said) for w in words) for said in rest]
        if score and (not every or max(said_in) == len(words)):
            found.append((score, entry, said_in.index(max(said_in))))
    found.sort(key=lambda f: (-f[0], f[1].name))
    return [(entry, passage) for _, entry, passage in found]


async def _by_meaning(
    db: AsyncSession, all_: list[Entry], q: str
) -> tuple[list[tuple[Entry, int, float]], bool]:
    """The closest to the question, by their closest passage, and whether a model answered."""
    local = await embeddings.active(db)
    if local is None:
        return [], False
    try:
        [question] = await local.embed_queries([q])
    except EmbedderUnavailable:
        return [], False
    distance = cast(SkillVector.vector, Vector(len(question))).op("<=>", return_type=Float)(
        cast(question, Vector(len(question)))
    )
    rows = await db.execute(
        select(SkillVector.ref, SkillVector.position, distance)
        .where(SkillVector.model == local.key)
        .order_by(distance, SkillVector.ref, SkillVector.position)
    )
    known, best = {e.ref: e for e in all_}, {}
    for ref, position, far in rows.all():
        entry = known.get(ref)
        if entry and ref not in best and position < len(entry.passages):
            best[ref] = (entry, position, round(1.0 - float(far), 4))
    return list(best.values()), True


def _says(entry: Entry, words: list[str]) -> list[str]:
    said = [x for text in entry.passages for x in _words(text)]
    return [w for w in words if _said(w, said)]


def _why(passage: str, words: list[str]) -> str:
    """The part of the passage where the question's words are, or how it starts."""
    text = " ".join(passage.split())
    if len(text) <= WHY:
        return text
    spots = [
        m.start()
        for m in re.finditer(r"\w+", text)
        if any(_like(w, x) for w in words for x in _words(m[0]))
    ]
    start = max(0, spots[0] - 60) if spots and spots[0] > WHY - 40 else 0
    start = text.find(" ", start) + 1 if start else 0
    part = text[start : start + WHY]
    end = "" if start + WHY >= len(text) else "…"
    return ("…" if start else "") + (part.rsplit(" ", 1)[0] if end else part) + end


async def find(db: AsyncSession, q: str, limit: int = 8) -> Found:
    """The skills most like what is asked, best first, with why."""
    all_, words = await entries(db), asked(q)
    if not words:
        return Found([], by_meaning=False, indexing=False)
    near, by_meaning = await _by_meaning(db, all_, q.strip())
    # A shared word is a worse clue than the meaning: with a model, they all have to be there.
    said = _by_words(all_, words, every=bool(near))
    score: dict[str, float] = defaultdict(float)
    where: dict[str, int] = {}
    for rank, (entry, passage) in enumerate(said, start=1):
        # Being mentioned somewhere in the text counts half of saying it is for that.
        score[entry.ref] += (1 if passage < skill_index.SAYS else 0.5) / (RRF_K + rank)
        where[entry.ref] = passage
    for rank, (entry, passage, _) in enumerate(near, start=1):
        score[entry.ref] += 1 / (RRF_K + rank)
        where.setdefault(entry.ref, passage)
    alike = {entry.ref: likeness for entry, _, likeness in near}
    known = {e.ref: e for e in all_}
    hits = [
        Hit(
            known[ref],
            _why(known[ref].passages[where[ref]], words),
            _says(known[ref], words),
            alike.get(ref),
        )
        for ref in sorted(score, key=lambda ref: -score[ref])[:limit]
    ]
    indexing = by_meaning and await skill_index.behind(db, {e.ref: e.passages for e in all_})
    return Found(hits, by_meaning, indexing)
