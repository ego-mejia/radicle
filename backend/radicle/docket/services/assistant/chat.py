"""Radi's answers, straight from the usage guide: Radicle calls no language model (ADR 0052)."""

from dataclasses import dataclass, field
from typing import Literal

from radicle.docket.services.assistant import guide, tours

Language = Literal["en", "es"]
NOT_FOUND = {
    "en": "I could not find that in the guide. Try other words, like *create a project* or "
    "*board columns*.",
    "es": "No encontré eso en la guía. Prueba con otras palabras, como *crear un proyecto* o "
    "*columnas del board*.",
}
RELATED = {"en": "Related", "es": "Relacionado"}
ANYTHING_ELSE = {
    "en": "Happy to help! What else would you like to do in Radicle?",
    "es": "¡Con gusto! ¿Qué más quieres hacer en Radicle?",
}


@dataclass
class Reply:
    answer: str
    sources: list[str] = field(default_factory=list)
    tour: list[tours.Step] = field(default_factory=list)


def answer(question: str, lang: Language) -> Reply:
    if not guide.terms(question):  # "ok", "thanks", "n": nothing to look up
        return Reply(ANYTHING_ELSE[lang])
    hits = guide.search(question, lang)
    if not hits:
        return Reply(NOT_FOUND[lang])
    best, others = hits[0], hits[1:]
    text = f"**{best.title}**\n\n{best.body}"
    if others:
        text += f"\n\n{RELATED[lang]}: " + ", ".join(f"*{s.title}*" for s in others)
    return Reply(text, [s.title for s in hits], tour=tours.guide_tour(best.key, lang))
