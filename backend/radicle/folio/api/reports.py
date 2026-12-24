"""Reports with checked numbers over REST (RAD-192, ADR 0079)."""

import uuid
from datetime import date
from typing import Literal

from fastapi import APIRouter, Depends
from pydantic import Field

from radicle.docket.public import ReportSource
from radicle.folio.api.publishing import SubmissionOut, submission_out
from radicle.folio.api.ui_elements import reads_docs
from radicle.folio.services import nodes, quality, reports
from radicle.platform.api.deps import CurrentPrincipal, Db
from radicle.platform.api.schemas import Input

router = APIRouter(tags=["folio"], dependencies=[Depends(reads_docs)])


class ReportSourceIn(Input):
    number: str = Field(max_length=40, description="As the text says it, e.g. 14 or 2.5")
    what: str = Field(min_length=1, max_length=200, description="What it counts, for who reads")
    id: str | None = Field(
        default=None, max_length=200, description="An id of report-numbers, same project and days"
    )
    query: str | None = Field(
        default=None, max_length=1000, description="Or RQL that gives that many tickets"
    )
    ticket: str | None = Field(
        default=None, max_length=20, description="Or the key of a ticket that says it"
    )


class ReportIn(Input):
    title: str = Field(min_length=1, max_length=200, description="The result, not the topic")
    answer: str = Field(
        min_length=1, max_length=600, description="What the reader wants to know, first"
    )
    detail_md: str = Field(default="", max_length=20_000, description="The rest, in Markdown")
    sources: list[ReportSourceIn] = Field(
        default_factory=list, max_length=60, description="One per number the text says"
    )
    project: str | None = Field(default=None, max_length=10, description="How a project is going")
    ticket: str | None = Field(default=None, max_length=20, description="Or a closed ticket")
    start: date | None = Field(default=None, description="First day of a project's report")
    end: date | None = Field(default=None, description="Last one; today if left out")
    language: Literal["es", "en"] = "en"
    owner: str | None = Field(default=None, description="Handle of the person it belongs to")

    def data(self) -> reports.ReportData:
        sent = self.model_dump(exclude={"sources", "detail_md", "space"})
        sources = [ReportSource(**s.model_dump()) for s in self.sources]
        return reports.ReportData(**sent, detail=self.detail_md, sources=sources)


class ReportCreate(ReportIn):
    space: str | None = Field(
        default=None, description="Space key; the one with the project's pages if left out"
    )


@router.post("/reports", response_model=SubmissionOut, status_code=201)
async def create_report(body: ReportCreate, principal: CurrentPrincipal, db: Db) -> SubmissionOut:
    """Writes the page and sends it to To approve, also when a person writes it. 422
    `report_numbers` says which numbers are wrong or have no source, and nothing is saved."""
    today = quality.today()
    sent = await reports.save(db, principal.user, body.data(), today=today, space=body.space)
    return await submission_out(db, sent)


@router.put("/nodes/{node_id}/report", response_model=SubmissionOut)
async def replace_report(
    node_id: uuid.UUID, body: ReportIn, principal: CurrentPrincipal, db: Db
) -> SubmissionOut:
    """Writes the whole report again over the one it has, and sends it to To approve."""
    node = await nodes.get_node(db, principal.user, node_id)
    today = quality.today()
    sent = await reports.save(db, principal.user, body.data(), today=today, node=node)
    return await submission_out(db, sent)
