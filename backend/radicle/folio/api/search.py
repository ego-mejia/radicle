"""Searching Folio over REST (Folio 1.6): /api/v1/folio/search."""

import time
import uuid
from datetime import date
from typing import Literal

from fastapi import APIRouter, Query
from pydantic import Field

from radicle.folio.services import access, analytics, vectors
from radicle.folio.services import search as search_service
from radicle.platform import authz
from radicle.platform.api.deps import CurrentPrincipal, Db, InstanceAdmin
from radicle.platform.api.schemas import Input, Output

router = APIRouter(tags=["folio"])


class HitOut(Output):
    node_id: uuid.UUID
    title: str
    description: str
    section: list[str] = Field(description="Heading path of the best matching section")
    anchor: str | None
    url: str = Field(description="Link to the page, at the section")
    snippet: str = Field(description="Matching words between ** for text matches")
    space: str
    doc_type: str | None
    score: float
    matched_by: list[str] = Field(description="text, semantic or both")
    status: Literal["draft", "published", "in_review", "verified", "outdated"]


class SearchOut(Output):
    mode: Literal["hybrid", "text", "semantic"]
    items: list[HitOut]
    search_id: uuid.UUID | None = Field(
        description="Send it to /analytics/searches/{search_id}/click with the result opened; "
        "null with track=false"
    )


@router.get("/search", response_model=SearchOut)
async def search(
    principal: CurrentPrincipal,
    db: Db,
    q: str = Query(min_length=1, max_length=500, description="Words or a question"),
    mode: Literal["hybrid", "text", "semantic"] = "hybrid",
    space: str | None = None,
    kind: Literal["page", "blog_post"] | None = None,
    doc_type: str | None = None,
    label: str | None = None,
    author: str | None = None,
    owner: str | None = None,
    project: str | None = Query(default=None, description="A Docket project key, e.g. PA"),
    audience: str | None = None,
    language: str | None = None,
    published_from: date | None = Query(default=None, alias="from"),
    published_to: date | None = Query(default=None, alias="to"),
    limit: int = Query(default=10, ge=1, le=50),
    track: bool = Query(
        default=True, description="false for search-as-you-type, so analytics skip it"
    ),
) -> SearchOut:
    """Pages you can see, one result per page at its best section. Hybrid fuses text and
    semantic search; without a search model or an AI provider it is text only."""
    (await authz.authorize(db, principal.user, "folio", "folio.read")).raise_if_denied()
    filters = search_service.Filters(
        space=space,
        kind=kind,
        doc_type=doc_type,
        label=label,
        author=author,
        owner=owner,
        project=project,
        audience=audience,
        language=language,
        published_from=published_from,
        published_to=published_to,
    )
    hits = await search_service.search(
        db, principal.user, q, mode=mode, filters=filters, limit=limit
    )
    logged = await analytics.log_search(db, principal.user, q, mode, len(hits)) if track else None
    return SearchOut(
        mode=mode,
        search_id=logged.id if logged else None,
        items=[
            HitOut(
                node_id=h.node_id,
                title=h.title,
                description=h.description,
                section=h.heading_path,
                anchor=h.anchor,
                url=h.url,
                snippet=h.snippet,
                space=h.space,
                doc_type=h.doc_type,
                score=h.score,
                matched_by=h.matched_by,
                status=h.status,
            )
            for h in hits
        ],
    )


class TrialIn(Input):
    model: str = Field(description="A downloaded search model, active or not")
    q: str = Field(min_length=1, max_length=500)
    limit: int = Field(default=5, ge=1, le=20)


class TrialHitOut(Output):
    node_id: uuid.UUID
    title: str
    description: str
    score: float = Field(description="From -1 to 1; closer to 1 means closer meaning")


class TrialOut(Output):
    model: str
    items: list[TrialHitOut]
    latency_ms: int


@router.post("/search/try", response_model=TrialOut)
async def try_model(body: TrialIn, admin: InstanceAdmin, db: Db) -> TrialOut:
    """Search the docs' titles and descriptions with a downloaded model before switching
    to it (RAD-203). Instance admins, who manage the search models."""
    start = time.perf_counter()
    visible = await access.node_filter(db, admin)
    hits = await vectors.trial(db, visible, body.model, body.q, body.limit)
    return TrialOut(
        model=body.model,
        items=[TrialHitOut(**h.__dict__) for h in hits],
        latency_ms=round((time.perf_counter() - start) * 1000),
    )
