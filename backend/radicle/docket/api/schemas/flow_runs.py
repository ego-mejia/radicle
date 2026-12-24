from typing import Any

from pydantic import Field

from radicle.docket.db.models import FlowRunStatus, FlowStep, FlowStepStatus
from radicle.docket.services.flow_graph import Gate
from radicle.docket.services.flow_runs import RunView, Waiting
from radicle.platform.api.schemas import Input, Output, UtcDatetime


class FlowRunStart(Input):
    flow: str = Field(description="Slug of a flow with a published version, e.g. ship-a-feature")


class FinishStep(Input):
    outcome: str | None = Field(
        default=None,
        max_length=120,
        description="The way out: its condition (when) or port. Needed when the stage has "
        "several ways out without a default",
    )
    summary: str = Field(default="", max_length=4000, description="What was delivered")


class AskHuman(Input):
    question: str = Field(min_length=1, max_length=4000)


class AnswerHuman(Input):
    answer: str = Field(min_length=1, max_length=4000)


class DecideStep(Input):
    approve: bool = Field(description="True passes the gate; false sends the stage back")
    note: str = Field(default="", max_length=2000)


class FlowQuestionOut(Output):
    question: str
    asked_at: str
    answer: str | None = None
    answered_by: str | None = None
    answered_at: str | None = None


class FlowStepOut(Output):
    number: int
    stage: str
    stage_name: str
    gate: Gate
    status: FlowStepStatus
    assignee: str | None
    notice: str = Field(description="Why nobody is assigned, if so")
    outcome: str | None
    summary: str
    questions: list[FlowQuestionOut]
    decided_by: str | None
    decision_note: str
    created_at: UtcDatetime
    started_at: UtcDatetime | None
    finished_at: UtcDatetime | None
    decided_at: UtcDatetime | None

    @classmethod
    def build(cls, view: RunView, s: FlowStep) -> "FlowStepOut":
        stage = view.definition.stage(s.stage)
        return cls(
            number=s.number,
            stage=s.stage,
            stage_name=stage.name,
            gate=stage.gate,
            status=s.status,
            assignee=s.assignee.handle if s.assignee else None,
            notice=s.notice,
            outcome=s.outcome,
            summary=s.summary,
            questions=[FlowQuestionOut(**q) for q in s.questions],
            decided_by=s.decided_by.handle if s.decided_by else None,
            decision_note=s.decision_note,
            created_at=s.created_at,
            started_at=s.started_at,
            finished_at=s.finished_at,
            decided_at=s.decided_at,
        )


class FlowStageBrief(Output):
    """What the current stage asks for, from the run's flow version."""

    key: str
    name: str
    role: str | None
    agent: str | None
    gate: Gate
    deliverable: str
    instructions: str
    skills: list[str]


class FlowRunOut(Output):
    id: str
    ticket: str
    flow: str
    flow_name: str
    version: int
    status: FlowRunStatus
    stage: str | None = Field(description="The current stage's key; null once the run ends")
    outcomes: list[str] = Field(description="What finish_step accepts as outcome now")
    brief: FlowStageBrief | None = Field(description="The current stage; null once it ends")
    started_by: str | None
    created_at: UtcDatetime
    finished_at: UtcDatetime | None
    steps: list[FlowStepOut]

    @classmethod
    def build(cls, view: RunView) -> "FlowRunOut":
        run = view.run
        stage = view.definition.stage(run.stage) if run.stage else None
        fields = set(FlowStageBrief.model_fields)
        brief = FlowStageBrief(**stage.model_dump(include=fields)) if stage else None
        return cls(
            id=str(run.id),
            ticket=view.key,
            flow=view.flow.slug,
            flow_name=view.flow.name,
            version=run.version.number,
            status=run.status,
            stage=run.stage,
            outcomes=view.outcomes(),
            brief=brief,
            started_by=run.started_by.handle if run.started_by else None,
            created_at=run.created_at,
            finished_at=run.finished_at,
            steps=[FlowStepOut.build(view, s) for s in run.steps],
        )


class FlowApprovalOut(Output):
    """A step that waits for the caller: a review, an approval or an answer."""

    ticket: str
    title: str
    flow: str
    flow_name: str
    step: FlowStepOut
    question: str | None = Field(description="The open question, when it waits for an answer")

    @classmethod
    def build(cls, w: Waiting) -> "FlowApprovalOut":
        step = FlowStepOut.build(w.view, w.step)
        open_q: Any = w.step.questions[-1] if w.step.status is FlowStepStatus.asking else None
        return cls(
            ticket=w.view.key,
            title=w.title,
            flow=w.view.flow.slug,
            flow_name=w.view.flow.name,
            step=step,
            question=open_q["question"] if open_q else None,
        )
