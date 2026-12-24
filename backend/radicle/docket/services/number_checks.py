"""Whether the numbers someone wrote in a report are true (RAD-192, ADR 0079): each one comes
with a source and Radicle gets the same from it, or says what is wrong."""

import re
from dataclasses import dataclass
from decimal import ROUND_HALF_UP, Decimal

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from radicle.docket.db.models import Comment, User
from radicle.docket.services.report_numbers import Number, count, one_ticket
from radicle.platform.errors import NotFound, ValidationFailed

NUMBER = re.compile(r"\d+(?:[.,]\d+)*")
THOUSANDS = re.compile(r"\d{1,3}(?:[.,]\d{3})+")
# "1,234.5" and "1.234,5": the last mark is the one of the decimals.
MIXED = re.compile(r"(\d{1,3}(?:([.,])\d{3})+)(?!\2)[.,](\d+)")

# People also write the small ones with letters: a ticket that says "diez" says 10.
IN_LETTERS = {
    word: Decimal(value)
    for words in (
        "two three four five six seven eight nine ten eleven twelve",
        "dos tres cuatro cinco seis siete ocho nueve diez once doce",
    )
    for value, word in enumerate(words.split(), start=2)
}


@dataclass(frozen=True)
class Source:
    """What someone says about a number of theirs, with one place where Radicle can check it."""

    number: str
    what: str
    id: str | None = None
    query: str | None = None
    ticket: str | None = None


def values_of(text: str) -> set[Decimal]:
    """What a number as people write it can mean: '1.200' is 1200 or 1.2, '2,5' is 2.5."""
    found = NUMBER.search(text)
    if found is None:
        return set()
    said = found[0]
    if mixed := MIXED.fullmatch(said):
        return {Decimal(f"{re.sub('[.,]', '', mixed[1])}.{mixed[3]}")}
    out = {Decimal(re.sub("[.,]", "", said))} if THOUSANDS.fullmatch(said) else set()
    if len(re.findall("[.,]", said)) <= 1:
        out.add(Decimal(said.replace(",", ".")))
    return out


def same(text: str, value: float) -> bool:
    """Whether they are the same, rounded to the decimals the text has: 5.33 can be 5.3 or 5."""
    actual = Decimal(str(value))
    return any(
        actual.quantize(Decimal(1).scaleb(min(int(v.as_tuple().exponent), 0)), ROUND_HALF_UP) == v
        for v in values_of(text)
    )


def shown(value: float) -> str:
    return str(int(value)) if value == int(value) else str(value)


async def _said_in(db: AsyncSession, user: User, key: str) -> str:
    """All a ticket says: its title, its text and its comments."""
    ticket = await one_ticket(db, user, key)
    comments = await db.scalars(
        select(Comment.body_md).where(Comment.ticket_id == ticket.id, Comment.deleted_at.is_(None))
    )
    return "\n".join([ticket.title, ticket.description_md, *comments])


def _says(text: str, number: str) -> bool:
    wanted = values_of(number)
    in_letters = {IN_LETTERS[w] for w in re.findall(r"[a-z]+", text.lower()) if w in IN_LETTERS}
    return bool(in_letters & wanted) or any(
        values_of(said) & wanted for said in NUMBER.findall(text)
    )


async def problem(
    db: AsyncSession, user: User, source: Source, known: dict[str, Number]
) -> str | None:
    """What is wrong with a number, or None when Radicle gets the same."""
    if not values_of(source.number):
        return f"'{source.number}' is not a number. Write it with digits."
    if sum(1 for place in (source.id, source.query, source.ticket) if place) != 1:
        return f"{source.number}: say where it comes from with one of id, query or ticket."
    if source.id:
        found = known.get(source.id)
        if found is None:
            return (
                f"{source.number}: there is no '{source.id}' here. Use one of the ids of "
                "get_report_numbers for the same project and days, or ticket."
            )
        if not same(source.number, found.value):
            return f"You say {source.number} and {source.id} is {shown(found.value)}."
        return None
    if source.query:
        value = await count(db, user, source.query)
        if not same(source.number, value):
            return f"You say {source.number} and `{source.query}` gives {value}."
        return None
    key = (source.ticket or "").strip().upper()
    try:
        text = await _said_in(db, user, key)
    except NotFound:
        return f"{source.number}: {key} not found, or you can't see it."
    except ValidationFailed as exc:
        return exc.detail
    return None if _says(text, source.number) else f"{key} does not say {source.number}."
