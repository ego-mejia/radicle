"""Flow runs (RAD-114, ADR 0055): Radicle records each run of a flow on a ticket and the
state of each step. The connected agent moves it over MCP (start_step, finish_step,
ask_human); Radicle never runs an agent or calls a model (ADR 0052 D5).

Finishing a step applies its stage's gate: automatic advances along the edge the agent
chose, agent waits for another agent's review, human waits in To approve. Advancing opens
the next stage's step and assigns the ticket to that stage's agent, never to a person.
"""

from dataclasses import dataclass

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from radicle.docket.db.models import (
    OPEN_STEPS,
    AgentProfile,
    EventType,
    Flow,
    FlowRun,
    FlowRunStatus,
    FlowStep,
    FlowStepStatus,
    Project,
    ProjectMember,
    ProjectRole,
    Ticket,
    User,
    UserKind,
    utcnow,
)
from radicle.docket.services import flow_graph, flows, history
from radicle.docket.services.access import ProjectAccess
from radicle.docket.services.flow_graph import Definition, Stage
from radicle.docket.services.tickets import bump, load_ticket
from radicle.platform.errors import Conflict, NotFound


@dataclass(frozen=True)
class RunView:
    key: str  # the ticket's key
    run: FlowRun
    flow: Flow
    definition: Definition

    @property
    def current(self) -> FlowStep | None:
        step = self.run.steps[-1] if self.run.steps else None
        return step if step is not None and step.status in OPEN_STEPS else None


async def _view(db: AsyncSession, key: str, run: FlowRun) -> RunView:
    flow = await db.get(Flow, run.version.flow_id)
    if flow is None:  # pragma: no cover - a version is deleted with its flow
        raise NotFound("The run's flow is gone.", code="flow_not_found")
    return RunView(key, run, flow, flow_graph.parse(run.version.definition))


async def list_runs(db: AsyncSession, user: User, key: str) -> list[RunView]:
    """The ticket's runs, newest first."""
    access, ticket = await load_ticket(db, user, key)
    runs = await db.scalars(
        select(FlowRun).where(FlowRun.ticket_id == ticket.id).order_by(FlowRun.created_at.desc())
    )
    return [await _view(db, _key(access, ticket), r) for r in runs]


def _key(access: ProjectAccess, ticket: Ticket) -> str:
    return f"{access.project.key}-{ticket.number}"


async def _running(db: AsyncSession, ticket: Ticket) -> FlowRun | None:
    active = FlowRun.status == FlowRunStatus.active
    return await db.scalar(select(FlowRun).where(FlowRun.ticket_id == ticket.id, active))


async def start_run(db: AsyncSession, user: User, key: str, flow: str) -> RunView:
    """Run the newest published version of `flow` (the project's own or a template)."""
    access, ticket = await load_ticket(db, user, key, need=ProjectRole.member, write=True)
    busy = await _running(db, ticket)
    if busy is not None:
        raise Conflict(
            f"{_key(access, ticket)} already runs a flow, at stage '{busy.stage}'. Cancel it "
            "with cancel_flow_run to start another.",
            code="flow_run_active",
        )
    found = await flows.get_flow(db, user, flow, access.project.key)
    version = found.published
    if version is None:
        raise Conflict(
            f"Flow '{flow}' has no published version yet. A person who is a project admin "
            "publishes a draft with publish_flow_version.",
            code="flow_not_published",
        )
    run = FlowRun(ticket_id=ticket.id, version_id=version.id, started_by_id=user.id, steps=[])
    run.version = version
    db.add(run)
    view = RunView(_key(access, ticket), run, found.flow, flow_graph.parse(version.definition))
    await _open(db, user, access, ticket, view, view.definition.start)
    return view


async def _agent_for(db: AsyncSession, project: Project, stage: Stage) -> User | None:
    """The stage's agent if it works in the project, else the first agent there with the
    stage's role (ADR 0055 D4). Never a person."""
    members = (
        select(User)
        .join(ProjectMember, ProjectMember.user_id == User.id)
        .where(
            ProjectMember.project_id == project.id,
            ProjectMember.role.in_((ProjectRole.member, ProjectRole.admin)),
            User.kind == UserKind.agent,
            User.is_active.is_(True),
        )
        .order_by(User.handle)
        .limit(1)
    )
    if stage.agent:
        agent = await db.scalar(members.where(User.handle == stage.agent.lower()))
        if agent is not None:
            return agent
    if stage.role:
        role = func.lower(AgentProfile.role) == stage.role.strip().lower()
        return await db.scalar(
            members.join(AgentProfile, AgentProfile.user_id == User.id).where(role)
        )
    return None


def _assign(db: AsyncSession, actor: User, ticket: Ticket, to: User | None) -> None:
    if ticket.assignee_id == (to.id if to else None):
        return
    old = ticket.assignee.handle if ticket.assignee else None
    new = to.handle if to else None
    history.record(db, ticket, actor, EventType.field_changed, field="assignee", old=old, new=new)
    ticket.assignee_id = to.id if to else None
    ticket.assignee = to
    bump(ticket)


async def _open(
    db: AsyncSession,
    actor: User,
    access: ProjectAccess,
    ticket: Ticket,
    view: RunView,
    stage_key: str,
    *,
    assignee: User | None = None,
) -> FlowStep:
    """A new step on `stage_key`, assigned to `assignee` or else the stage's agent."""
    stage = view.definition.stage(stage_key)
    agent = assignee or await _agent_for(db, access.project, stage)
    who = f"@{stage.agent}" if stage.agent else f"with the role '{stage.role}'"
    step = FlowStep(
        number=len(view.run.steps) + 1,
        stage=stage_key,
        status=FlowStepStatus.ready,
        assignee_id=agent.id if agent else None,
        notice=""
        if agent
        else f"No agent {who} works in {access.project.key}, so "
        f"{view.key} is unassigned. Add one as a member, or take the step with start_step.",
        questions=[],
    )
    step.assignee = agent
    view.run.steps.append(step)
    view.run.stage = stage_key
    view.run.updated_at = utcnow()
    _assign(db, actor, ticket, agent)
    await db.flush()
    return step
