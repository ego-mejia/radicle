"""Flow runs (RAD-114, ADR 0055): Radicle records each run of a flow on a ticket and the
state of each step. The connected agent moves it over MCP (start_step, finish_step,
ask_human); Radicle never runs an agent or calls a model (ADR 0052 D5).

Finishing a step applies its stage's gate: automatic advances along the edge the agent
chose, agent waits for another agent's review, human waits in To approve. Advancing opens
the next stage's step and assigns the ticket to that stage's agent, never to a person.
"""

import uuid
from dataclasses import dataclass
from typing import Any

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from radicle.docket.core.permissions import visible_tickets_clause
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
from radicle.docket.services import flow_events, flow_graph, flows, history
from radicle.docket.services.access import ROLE_RANK, ProjectAccess, role_in
from radicle.docket.services.flow_graph import Definition, Edge, Gate, Stage
from radicle.docket.services.tickets import bump, load_ticket
from radicle.platform.errors import Conflict, Forbidden, NotFound, ValidationFailed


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

    def outcomes(self) -> list[str]:
        """What finish_step accepts as outcome at the current stage."""
        if self.run.stage is None:
            return []
        return [e.when or e.port for _, e in _ways(self.definition, self.run.stage)]


def _ways(d: Definition, stage: str) -> list[tuple[int, Edge]]:
    return [(i, e) for i, e in enumerate(d.edges) if e.from_ == stage]


async def view_of(db: AsyncSession, key: str, run: FlowRun) -> RunView:
    """A run with its flow and the steps it follows; `key` is its ticket's."""
    flow = await db.get(Flow, run.version.flow_id)
    if flow is None:  # pragma: no cover - a version is deleted with its flow
        raise NotFound("The run's flow is gone.", code="flow_not_found")
    return RunView(key, run, flow, flow_graph.parse(run.definition or run.version.definition))


async def list_runs(db: AsyncSession, user: User, key: str) -> list[RunView]:
    """The ticket's runs, newest first."""
    access, ticket = await load_ticket(db, user, key)
    runs = await db.scalars(
        select(FlowRun).where(FlowRun.ticket_id == ticket.id).order_by(FlowRun.created_at.desc())
    )
    return [await view_of(db, _key(access, ticket), r) for r in runs]


async def get_run(db: AsyncSession, user: User, run_id: uuid.UUID) -> tuple[RunView, str]:
    """One run with its ticket's title, for whoever can see the ticket."""
    found = (
        await db.execute(
            select(FlowRun, Project.key, Ticket.number)
            .join(Ticket, Ticket.id == FlowRun.ticket_id)
            .join(Project, Project.id == Ticket.project_id)
            .where(FlowRun.id == run_id)
        )
    ).first()
    missing = NotFound("There is no such run, or you can't see its ticket.", code="run_not_found")
    if found is None:
        raise missing
    run, project, number = found
    try:
        _, ticket = await load_ticket(db, user, f"{project}-{number}")
    except NotFound:
        raise missing from None
    return await view_of(db, f"{project}-{number}", run), ticket.title


def _key(access: ProjectAccess, ticket: Ticket) -> str:
    return f"{access.project.key}-{ticket.number}"


async def _running(db: AsyncSession, ticket: Ticket) -> FlowRun | None:
    active = FlowRun.status == FlowRunStatus.active
    return await db.scalar(select(FlowRun).where(FlowRun.ticket_id == ticket.id, active))


async def _active(db: AsyncSession, user: User, key: str) -> tuple[ProjectAccess, Ticket, RunView]:
    access, ticket = await load_ticket(db, user, key, need=ProjectRole.member, write=True)
    run = await _running(db, ticket)
    if run is None:
        raise NotFound(
            f"{_key(access, ticket)} has no flow running. Start one with start_flow.",
            code="flow_run_not_found",
        )
    return access, ticket, await view_of(db, _key(access, ticket), run)


async def start_run(
    db: AsyncSession,
    user: User,
    key: str,
    flow: str,
    changes: dict[str, dict[str, Any]] | None = None,
    *,
    trigger: dict[str, Any] | None = None,
) -> RunView:
    """Run the newest published version of `flow` (the project's own or a template).
    `changes` says, by stage, another agent, skills or instructions for this ticket only.
    `trigger` is what started it, when nobody did it by hand (flow_triggers)."""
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
    own = await flows.changed(db, version.definition, changes) if changes else None
    run = FlowRun(
        ticket_id=ticket.id,
        version_id=version.id,
        definition=own,
        trigger=trigger,
        started_by_id=user.id,
        steps=[],
    )
    run.version, run.started_by = version, user
    db.add(run)
    parsed = flow_graph.parse(own or version.definition)
    view = RunView(_key(access, ticket), run, found.flow, parsed)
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


async def _deciders(db: AsyncSession, project: Project) -> list[User]:
    """The people who approve a human gate and answer questions: the project's admins."""
    return list(
        await db.scalars(
            select(User)
            .join(ProjectMember, ProjectMember.user_id == User.id)
            .where(
                ProjectMember.project_id == project.id,
                ProjectMember.role == ProjectRole.admin,
                User.kind == UserKind.human,
                User.is_active.is_(True),
            )
        )
    )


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
    to = [agent] if agent else await _deciders(db, access.project)
    await flow_events.emit(db, flow_events.READY, actor, view.run, step, to=to)
    return step


def _claim(db: AsyncSession, user: User, ticket: Ticket, view: RunView, step: FlowStep) -> None:
    """An agent works on its own steps or unassigned ones; a person may take any."""
    owner = step.assignee
    if owner is not None and owner.id != user.id and user.kind is not UserKind.human:
        name = view.definition.stage(step.stage).name
        raise Forbidden(
            f"Stage '{name}' is @{owner.handle}'s. Only its agent, or a person, works on it.",
            code="flow_step_not_yours",
        )
    if step.assignee_id != user.id:
        step.assignee_id, step.assignee, step.notice = user.id, user, ""
        _assign(db, user, ticket, user)


async def start_step(db: AsyncSession, user: User, key: str) -> RunView:
    _, ticket, view = await _active(db, user, key)
    step = _require(view, "start it", FlowStepStatus.ready)
    _claim(db, user, ticket, view, step)
    step.status = FlowStepStatus.running
    step.started_at = utcnow()
    await db.flush()
    return view


def _require(view: RunView, doing: str, *allowed: FlowStepStatus) -> FlowStep:
    step = view.current
    if step is None or step.status not in allowed:
        now = step.status.value if step else "none"
        wanted = " or ".join(a.value for a in allowed)
        raise Conflict(
            f"The current step of {view.key} is {now}; it must be {wanted} to {doing}.",
            code="flow_step_state",
        )
    return step


def _edge(view: RunView, step: FlowStep, outcome: str | None) -> int | None:
    """The way out the agent chose: its `when` or port, or the only or default one."""
    ways = _ways(view.definition, step.stage)
    if not ways:
        return None  # a final stage: delivering it ends the flow
    labels = ", ".join(e.when or e.port for _, e in ways)
    if outcome and outcome.strip():
        said = outcome.strip().casefold()
        hits = [i for i, e in ways if (e.when or "").casefold() == said] or [
            i for i, e in ways if e.port.casefold() == said
        ]
        if len(hits) == 1:
            return hits[0]
        raise ValidationFailed(
            f"'{outcome}' is not one way out of '{step.stage}'. Use one of: {labels}.",
            code="flow_outcome_unknown",
            errors=[{"field": "outcome", "message": f"one of: {labels}"}],
        )
    defaults = [i for i, e in ways if not e.when]
    if len(ways) == 1 or len(defaults) == 1:
        return ways[0][0] if len(ways) == 1 else defaults[0]
    raise ValidationFailed(
        f"Stage '{step.stage}' has several ways out; pass outcome, one of: {labels}.",
        code="flow_outcome_required",
        errors=[{"field": "outcome", "message": f"one of: {labels}"}],
    )


def _check_loops(view: RunView, index: int | None) -> None:
    if index is None:
        return
    edge = view.definition.edges[index]
    if edge.max_loops is None:
        return
    taken = sum(1 for s in view.run.steps if s.edge == index and s.status is FlowStepStatus.done)
    if taken >= edge.max_loops:
        raise Conflict(
            f"The way '{edge.when or edge.port}' from '{edge.from_}' to '{edge.to}' was "
            f"taken {taken} times, its max_loops. Finish with another outcome or ask a "
            "person with ask_human.",
            code="flow_loop_limit",
        )


async def finish_step(
    db: AsyncSession,
    user: User,
    key: str,
    *,
    outcome: str | None = None,
    summary: str = "",
    tokens: int | None = None,
) -> RunView:
    """Deliver the current stage. Its gate decides whether the run advances now. `tokens` is
    what the agent says it used, if it knows."""
    access, ticket, view = await _active(db, user, key)
    step = _require(view, "finish it", FlowStepStatus.ready, FlowStepStatus.running)
    _claim(db, user, ticket, view, step)
    index = _edge(view, step, outcome)
    _check_loops(view, index)
    now = utcnow()
    step.started_at = step.started_at or now
    step.finished_at = now
    step.edge = index
    # With one way out there was nothing to choose: "out" would only be noise in the history.
    chose = len(_ways(view.definition, step.stage)) > 1
    step.outcome = outcome.strip() if chose and outcome and outcome.strip() else None
    step.summary = summary.strip()[:4000]
    step.tokens = tokens
    gate = view.definition.stage(step.stage).gate
    if gate is Gate.automatic:
        await _advance(db, user, access, ticket, view, step)
    else:
        step.status = FlowStepStatus.review if gate is Gate.agent else FlowStepStatus.approval
        view.run.updated_at = now
        await db.flush()
        await _waiting(db, user, access, view, step)
    return view


async def _waiting(
    db: AsyncSession, actor: User, access: ProjectAccess, view: RunView, step: FlowStep
) -> None:
    """Tell who decides: for a review, the next stage's agent; else the project's admins."""
    to = await _deciders(db, access.project)
    if step.status is FlowStepStatus.review:
        nxt = view.definition.edges[step.edge].to if step.edge is not None else None
        agent = await _agent_for(db, access.project, view.definition.stage(nxt)) if nxt else None
        to = [agent] if agent and agent.id != step.assignee_id else []
    await flow_events.emit(db, flow_events.WAITING, actor, view.run, step, to=to)


async def _advance(
    db: AsyncSession,
    actor: User,
    access: ProjectAccess,
    ticket: Ticket,
    view: RunView,
    step: FlowStep,
) -> None:
    """The step passed its gate: open the next stage, or end the run at a final stage."""
    step.status = FlowStepStatus.done
    if step.edge is None:
        run = view.run
        run.status, run.stage, run.finished_at = FlowRunStatus.done, None, utcnow()
        await db.flush()
        await flow_events.emit(db, flow_events.FINISHED, actor, run, step, to=[])
        return
    await _open(db, actor, access, ticket, view, view.definition.edges[step.edge].to)


async def decide(
    db: AsyncSession, user: User, key: str, *, approve: bool, note: str = "", in_app: bool = False
) -> RunView:
    """Pass a delivered stage through its gate, or send it back to be done again: another
    agent reviews an agent gate, a person approves a human gate. Nobody decides on their
    own step, except a person `in_app`: their Claude delivers with their token, and it is
    them who looks at it in Radicle (ADR 0072)."""
    access, ticket, view = await _active(db, user, key)
    step = _require(view, "decide on it", FlowStepStatus.review, FlowStepStatus.approval)
    if step.status is FlowStepStatus.approval and user.kind is not UserKind.human:
        raise Forbidden(
            "A person approves this stage in To approve. Agents review only stages whose "
            "gate is agent.",
            code="flow_gate_needs_person",
        )
    if step.assignee_id == user.id and not (in_app and user.kind is UserKind.human):
        raise Forbidden(
            "You delivered this stage, so someone else decides on it. If you are a person, "
            "decide in Radicle, in To approve.",
            code="flow_gate_own_step",
        )
    step.decided_by_id, step.decided_by, step.decided_at = user.id, user, utcnow()
    step.decision_note = note.strip()[:2000]
    if approve:
        await _advance(db, user, access, ticket, view, step)
    else:
        step.status = FlowStepStatus.returned
        await _open(db, user, access, ticket, view, step.stage, assignee=step.assignee)
    return view


async def ask_human(db: AsyncSession, user: User, key: str, question: str) -> RunView:
    """The agent needs a person: the step waits in To approve until one answers."""
    access, ticket, view = await _active(db, user, key)
    step = _require(view, "ask", FlowStepStatus.ready, FlowStepStatus.running)
    if not question.strip():
        raise ValidationFailed("Write the question for the person.", code="flow_question_empty")
    _claim(db, user, ticket, view, step)
    now = utcnow()
    asked = {"question": question.strip()[:4000], "asked_at": now.isoformat(), "answer": None}
    step.questions = [*step.questions, asked]
    step.status, step.started_at = FlowStepStatus.asking, step.started_at or now
    await db.flush()
    await _waiting(db, user, access, view, step)
    return view


async def answer(db: AsyncSession, user: User, key: str, text: str) -> RunView:
    """A person answers the agent's question; the step goes back to running."""
    _, _, view = await _active(db, user, key)
    step = _require(view, "answer it", FlowStepStatus.asking)
    if user.kind is not UserKind.human:
        raise Forbidden("A person answers an agent's question.", code="flow_answer_needs_person")
    if not text.strip():
        raise ValidationFailed("Write the answer.", code="flow_answer_empty")
    last = {
        **step.questions[-1],
        "answer": text.strip()[:4000],
        "answered_by": user.handle,
        "answered_at": utcnow().isoformat(),
    }
    step.questions = [*step.questions[:-1], last]
    step.status = FlowStepStatus.running
    await db.flush()
    to = [step.assignee] if step.assignee else []
    await flow_events.emit(db, flow_events.READY, user, view.run, step, to=to)
    return view


async def cancel(db: AsyncSession, user: User, key: str) -> RunView:
    """Stop the ticket's run; the ticket can start another."""
    _, _, view = await _active(db, user, key)
    step = view.current
    if step is not None:
        step.status = FlowStepStatus.cancelled
    run = view.run
    run.status, run.stage, run.finished_at = FlowRunStatus.cancelled, None, utcnow()
    await db.flush()
    await flow_events.emit(db, flow_events.FINISHED, user, run, step, to=[])
    return view


@dataclass(frozen=True)
class Waiting:
    view: RunView
    step: FlowStep
    title: str  # the ticket's

    @property
    def since(self) -> Any:
        q = self.step.questions
        return (
            q[-1]["asked_at"]
            if self.step.status is FlowStepStatus.asking
            else self.step.finished_at
        )


async def waiting_for(db: AsyncSession, user: User, *, in_app: bool = False) -> list[Waiting]:
    """Steps that wait for this user's decision, newest first: a person approves human gates
    and answers questions; agents and people review agent gates. One's own step only for a
    person in the app (see decide), and only in projects where the user is a member."""
    wanted = [FlowStepStatus.review]
    if user.kind is UserKind.human:
        wanted += [FlowStepStatus.approval, FlowStepStatus.asking]
    rows = await db.execute(
        select(FlowStep, FlowRun, Ticket, Project)
        .join(FlowRun, FlowRun.id == FlowStep.run_id)
        .join(Ticket, Ticket.id == FlowRun.ticket_id)
        .join(Project, Project.id == Ticket.project_id)
        .where(
            FlowRun.status == FlowRunStatus.active,
            FlowStep.status.in_(wanted),
            Ticket.deleted_at.is_(None),
            visible_tickets_clause(user),
        )
    )
    out: list[Waiting] = []
    roles: dict[Any, bool] = {}
    for step, run, ticket, project in rows.all():
        own = step.assignee_id == user.id and step.status is not FlowStepStatus.asking
        if own and not (in_app and user.kind is UserKind.human):
            continue
        if project.id not in roles:
            role = await role_in(db, user, project)
            roles[project.id] = (
                role is not None and ROLE_RANK[role] >= ROLE_RANK[ProjectRole.member]
            )
        if roles[project.id]:
            view = await view_of(db, f"{project.key}-{ticket.number}", run)
            out.append(Waiting(view, step, ticket.title))
    return sorted(out, key=lambda w: (str(w.since), str(w.step.id)), reverse=True)
