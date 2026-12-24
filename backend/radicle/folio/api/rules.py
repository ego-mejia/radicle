"""The team's rules over REST (RAD-191, ADR 0070)."""

import uuid
from typing import Literal

from fastapi import APIRouter, Depends, Query
from pydantic import Field

from radicle.folio.api.spaces import NodeRef, _ref
from radicle.folio.api.ui_elements import reads_docs
from radicle.folio.db.models import FolioNode
from radicle.folio.services import nodes, rules, spaces
from radicle.platform.api.deps import CurrentPrincipal, Db
from radicle.platform.api.schemas import Input, Output, UtcDatetime

router = APIRouter(tags=["folio"], dependencies=[Depends(reads_docs)])


class TeamRuleCaseOut(Output):
    key: str
    what: str = Field(description="What broke in that ticket")
    title: str | None = Field(description="Null when you can't see the ticket")
    status: str | None


class TeamRuleOut(Output):
    node: NodeRef
    space: str
    project: str | None
    title: str = Field(description="What kept breaking")
    rule: str
    why: str
    check: str = Field(description="How to check it")
    cases: list[TeamRuleCaseOut] = Field(description="The tickets where it happened")
    submission_id: uuid.UUID | None = Field(description="Set while it waits in To approve")
    updated_at: UtcDatetime

    @classmethod
    def build(cls, e: rules.Entry, found: rules.Rules) -> "TeamRuleOut":
        cases = [(c, found.tickets.get(c.key)) for c in e.rule.cases]
        return cls(
            node=_ref(e.node),
            space=e.space,
            project=e.project,
            title=e.title,
            rule=e.rule.rule,
            why=e.rule.why,
            check=e.rule.check,
            cases=[
                TeamRuleCaseOut(
                    key=c.key,
                    what=c.what,
                    title=t.title if t else None,
                    status=t.status if t else None,
                )
                for c, t in cases
            ],
            submission_id=e.submission_id,
            updated_at=e.node.updated_at,
        )


class TeamRulesOut(Output):
    items: list[TeamRuleOut] = Field(description="Published: the ones that happened most go first")
    waiting: list[TeamRuleOut] = Field(
        description="Sent to To approve, for who decides or sent them"
    )


class TeamRulePatch(Input):
    """The sections to change; what is left out stays as it was written."""

    title: str | None = Field(default=None, min_length=1, max_length=200)
    rule: str | None = Field(default=None, max_length=2000)
    why: str | None = Field(default=None, max_length=2000)
    check: str | None = Field(default=None, max_length=2000, description="How to check it")
    tickets: list[str] | None = Field(
        default=None, max_length=50, description='One per ticket: "PA-4: what broke there"'
    )
    project: str | None = Field(default=None, max_length=10, description="Whose rule it is")
    description: str | None = Field(
        default=None, max_length=400, description="From the rule itself if left out"
    )
    language: Literal["es", "en"] | None = None
    owner: str | None = Field(default=None, description="Handle of the person it belongs to")

    def data(self) -> rules.RuleData:
        return rules.RuleData(**self.model_dump())


class TeamRuleIn(TeamRulePatch):
    title: str = Field(min_length=1, max_length=200, description="What kept breaking")


class TeamRuleDraftOut(Output):
    node: NodeRef
    missing: list[str] = Field(description="Metadata and sections it still needs to be published")


async def _draft(db: Db, node: FolioNode) -> TeamRuleDraftOut:
    return TeamRuleDraftOut(node=_ref(node), missing=await rules.missing(db, node))


@router.get("/rules", response_model=TeamRulesOut)
async def list_rules(
    principal: CurrentPrincipal,
    db: Db,
    project: str | None = Query(default=None, description="Project key; every one if not"),
    q: str | None = Query(default=None, max_length=200, description="In its text or its tickets"),
) -> TeamRulesOut:
    """The published rules you can read, and the ones that wait for you."""
    found = await rules.listing(db, principal.user, project=project, q=q)
    return TeamRulesOut(
        items=[TeamRuleOut.build(e, found) for e in found.published],
        waiting=[TeamRuleOut.build(e, found) for e in found.waiting],
    )


@router.post("/spaces/{key}/rules", response_model=TeamRuleDraftOut, status_code=201)
async def create_rule(
    key: str, body: TeamRuleIn, principal: CurrentPrincipal, db: Db
) -> TeamRuleDraftOut:
    """A new rule as a draft page of the space, to finish in the editor or publish."""
    space = await spaces.get_space(db, principal.user, key)
    return await _draft(db, await rules.create(db, principal.user, space, body.data()))


@router.patch("/nodes/{node_id}/rule", response_model=TeamRuleDraftOut)
async def update_rule(
    node_id: uuid.UUID, body: TeamRulePatch, principal: CurrentPrincipal, db: Db
) -> TeamRuleDraftOut:
    """Changes only the sections you send, in the rule's draft."""
    node = await nodes.get_node(db, principal.user, node_id)
    return await _draft(db, await rules.update(db, principal.user, node, body.data()))
