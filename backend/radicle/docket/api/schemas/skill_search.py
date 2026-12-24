from pydantic import Field

from radicle.docket.services.skill_search import Found, Hit
from radicle.platform.api.schemas import Output


class SkillMatch(Output):
    slug: str = Field(description="Its slug here, or its name in the package if not installed")
    name: str
    description: str
    kind: str | None = Field(description="What it is for: code, write, visual, security...")
    installed: bool = Field(description="Off, it is in a package this instance can install")
    pack: str | None = Field(description="The package it comes with")
    pack_name: str | None
    approved_version: int | None = Field(description="The version agents load")
    allowed: bool = Field(description="Off, no agent loads it")
    agents: list[str] = Field(description="Handles of the agents that load it")
    risk: str | None = Field(description="What SkillSpector said: low, medium, high or critical")
    found: list[str] = Field(description="The kinds of finding, most severe first")
    why: str = Field(description="The part of the skill most like what was asked")
    words: list[str] = Field(description="The words of the question it says")
    likeness: float | None = Field(description="To what was asked, with a search model: up to 1")

    @classmethod
    def build(cls, hit: Hit) -> "SkillMatch":
        e, here = hit.entry, hit.entry.here
        name_there = here.skill.pack_slug if here else None
        offer = e.offer or next(
            (s for s in e.pack.skills if s.slug == name_there) if e.pack else iter(()), None
        )
        return cls(
            slug=here.skill.slug if here else e.name,
            name=e.name,
            description=e.about,
            kind=e.kind,
            installed=here is not None,
            pack=e.pack.id if e.pack else None,
            pack_name=e.pack.name if e.pack else None,
            approved_version=here.approved.number if here and here.approved else None,
            allowed=here.skill.allowed if here else False,
            agents=here.agents if here else [],
            risk=offer.risk if offer else None,
            found=list(offer.found) if offer else [],
            why=hit.why,
            words=hit.words,
            likeness=hit.likeness,
        )


class SkillSearchOut(Output):
    items: list[SkillMatch]
    by_meaning: bool = Field(description="Off, there is no search model and only words count")
    indexing: bool = Field(description="Some skills are still being read by the search model")

    @classmethod
    def build(cls, found: Found) -> "SkillSearchOut":
        return cls(
            items=[SkillMatch.build(h) for h in found.items],
            by_meaning=found.by_meaning,
            indexing=found.indexing,
        )
