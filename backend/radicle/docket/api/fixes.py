"""Bugs and fixes of a project, to find what keeps breaking (RAD-191, ADR 0070)."""

from datetime import UTC, date, datetime, time
from typing import Annotated

from fastapi import APIRouter, Query
from pydantic import Field

from radicle.docket.services import fixes
from radicle.platform.api.deps import CurrentPrincipal, Db
from radicle.platform.api.schemas import Output, UtcDatetime

router = APIRouter(prefix="/projects/{key}", tags=["fixes"])


class FixPullRequestOut(Output):
    title: str
    url: str
    branch: str | None


class FixOut(Output):
    key: str
    type: str
    title: str
    status: str
    closed: bool
    area: str | None
    tags: list[str]
    at: UtcDatetime = Field(description="When it was closed, or reported if it is still open")
    reopened: int = Field(description="Times it went back from done")
    about: str = Field(description="Its description, cut")
    comments: list[str] = Field(description="The last three, cut")
    pull_requests: list[FixPullRequestOut]


class FixesOut(Output):
    items: list[FixOut]
    total: int


@router.get("/fixes", response_model=FixesOut)
async def list_fixes(
    key: str,
    principal: CurrentPrincipal,
    db: Db,
    since: date | None = None,
    limit: Annotated[int, Query(ge=1, le=100)] = 30,
    offset: Annotated[int, Query(ge=0)] = 0,
) -> FixesOut:
    """The project's bugs, and the tickets that repaired something by their tags, area, title
    or pull requests, newest first. Tickets with a security level are never here."""
    start = datetime.combine(since, time.min, UTC) if since else None
    found = await fixes.listing(db, principal.user, key, since=start, limit=limit, offset=offset)
    return FixesOut.model_validate(
        {"items": [vars(f) for f in found.items], "total": found.total}, from_attributes=True
    )
