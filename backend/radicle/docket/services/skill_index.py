"""The vectors that find skills by meaning (ADR 0080): each skill in passages, made by the local
search model in the worker. They are filled in the first time someone searches after a change,
so nothing has to remember to update them."""

import hashlib
import re
from collections.abc import Mapping, Sequence
from typing import Any

from sqlalchemy import delete, select
from sqlalchemy.ext.asyncio import AsyncSession

from radicle.docket.db.models import SkillVector
from radicle.platform.services import embeddings, queue
from radicle.platform.services.embedder import EmbedderUnavailable

JOB = "docket_skill_vectors"
BATCH = 64
PASSAGE = 600  # characters; what a small model reads well
SECTIONS = 8
SAYS = 2  # its name with its description, and when it is used: what is compared by meaning

Passages = Mapping[str, Sequence[str]]  # by the skill's ref


def passages(name: str, about: str, when: str = "", text: str = "") -> list[str]:
    """What says what a skill does: its name and description, when it is used, and each part of
    its SKILL.md without its code."""
    body = re.sub(r"\A---\n.*?\n---\n", "", text, flags=re.DOTALL)
    body = re.sub(r"^(`{3,}|~{3,}).*?^\1\s*$", "", body, flags=re.DOTALL | re.MULTILINE)
    parts = re.split(r"^#{1,6}\s+", body, flags=re.MULTILINE)
    told = [" ".join(part.split())[:PASSAGE] for part in parts if len(part.split()) > 3]
    # A skill nobody described is read by how its text starts.
    about = about.strip() or (told.pop(0) if told else "")
    return [f"{name.replace('-', ' ')}. {about}".strip(), when.strip(), *told[:SECTIONS]]


def _hash(text: str) -> str:
    return hashlib.sha256(text.encode()).hexdigest()


async def _stale(
    db: AsyncSession, model: str, wanted: Passages
) -> tuple[list[tuple[str, int, str]], set[tuple[str, int]]]:
    """The passages without a vector of this model, and the vectors of passages that are gone."""
    rows = await db.execute(
        select(SkillVector.ref, SkillVector.position, SkillVector.model, SkillVector.text_hash)
    )
    have = {(ref, position): (made_by, text) for ref, position, made_by, text in rows.all()}
    want = {(r, i): t for r, texts in wanted.items() for i, t in enumerate(texts[:SAYS]) if t}
    missing = [(*key, t) for key, t in want.items() if have.get(key) != (model, _hash(t))]
    return missing, have.keys() - want.keys()


async def behind(db: AsyncSession, wanted: Passages) -> bool:
    """Whether some skill is not in the index as it is now. If so, the worker brings it."""
    local = await embeddings.active(db)
    if local is None:
        return False
    missing, gone = await _stale(db, local.key, wanted)
    if missing or gone:
        await queue.enqueue(db, JOB, queueing_lock=JOB)
    return bool(missing)


@queue.handler(JOB)
async def refresh(db: AsyncSession, **_: Any) -> None:
    from radicle.docket.services.skill_search import entries

    local = await embeddings.active(db)
    if local is None:
        await db.execute(delete(SkillVector))
        return
    missing, gone = await _stale(db, local.key, {e.ref: e.passages for e in await entries(db)})
    for ref, position in gone:
        await db.execute(
            delete(SkillVector).where(SkillVector.ref == ref, SkillVector.position == position)
        )
    for start in range(0, len(missing), BATCH):
        batch = missing[start : start + BATCH]
        try:
            vectors = await local.embed_passages([text for *_, text in batch])
        except EmbedderUnavailable:
            return  # the next search that finds it behind asks again
        for (ref, position, text), vector in zip(batch, vectors, strict=True):
            row = SkillVector(
                ref=ref, position=position, text_hash=_hash(text), model=local.key, vector=vector
            )
            await db.merge(row)
        await db.flush()


async def _model_switched(db: AsyncSession, _: str | None) -> None:
    await queue.enqueue(db, JOB, queueing_lock=JOB)


embeddings.on_switch.append(_model_switched)
