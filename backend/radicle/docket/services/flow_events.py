"""Flow runs' events through the outbox (RAD-114, ADR 0055 D6). The agent whose turn it is
and the people who decide get a notification, which wakes a connected client; webhooks,
chat channels and automation rules get the public `flow.*` events. A restricted ticket's
events stay inside Radicle, and only people who can see the ticket are told."""

import uuid
from typing import Any

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from radicle.docket.core.permissions import can_see_ticket
from radicle.docket.db.models import Flow, FlowRun, FlowStep, Project, Ticket, User
from radicle.docket.services import flow_graph
from radicle.platform.config import get_settings
from radicle.platform.db.models import OutboxEvent
from radicle.platform.services import events
from radicle.platform.services.events import Notice, PublicEvent

APP = "docket"
READY, WAITING, FINISHED = "flow_step_ready", "flow_step_waiting", "flow_run_finished"
NAMES = {
    "flow.step_ready": "A flow stage is ready for its agent",
    "flow.step_waiting": "A flow stage waits for a review, an approval or an answer",
    "flow.run_finished": "A flow run ends",
}
# What a step waits for, by its status, in a title.
WAITS = {"review": "a review", "approval": "an approval", "asking": "an answer"}


def register() -> None:
    for name, label in NAMES.items():
        events.public_event(name, label)


async def emit(
    db: AsyncSession, kind: str, actor: User, run: FlowRun, step: FlowStep | None, *, to: list[User]
) -> None:
    """Record it in the caller's transaction; `to` are the users to tell. The step's state
    goes as it is now: it may have moved on when the worker reads it."""
    payload = {
        "run_id": str(run.id),
        "step_id": str(step.id) if step else None,
        "number": step.number if step else None,
        "status": step.status.value if step else None,
        "assignee": step.assignee.handle if step and step.assignee else None,
        "answered": bool(step and step.questions and step.questions[-1].get("answer")),
        "run_status": run.status.value,
        "users": [str(u.id) for u in to],
    }
    await events.emit(db, APP, kind, actor=actor, payload=payload)


async def _load(
    db: AsyncSession, event: OutboxEvent
) -> tuple[FlowRun, FlowStep | None, Ticket, str, dict[str, Any]] | None:
    run = await db.get(FlowRun, uuid.UUID(event.payload["run_id"]))
    ticket = await db.get(Ticket, run.ticket_id) if run else None
    if run is None or ticket is None or ticket.deleted_at is not None:
        return None
    step_id = event.payload.get("step_id")
    step = await db.get(FlowStep, uuid.UUID(step_id)) if step_id else None
    project = await db.get(Project, ticket.project_id)
    key = f"{project.key if project else '?'}-{ticket.number}"
    stage: dict[str, Any] = {}
    if step is not None:
        s = flow_graph.parse(run.version.definition).stage(step.stage)
        stage = {"key": s.key, "name": s.name, "gate": s.gate.value}
    return run, step, ticket, key, stage


@events.resolver(APP, READY, label="A flow stage is yours to do")
async def _ready(db: AsyncSession, event: OutboxEvent) -> list[Notice]:
    return await _tell(db, event)


@events.resolver(APP, WAITING, label="A flow stage waits for your decision")
async def _waiting(db: AsyncSession, event: OutboxEvent) -> list[Notice]:
    return await _tell(db, event)


async def _tell(db: AsyncSession, event: OutboxEvent) -> list[Notice]:
    loaded = await _load(db, event)
    if loaded is None:
        return []
    _, step, ticket, key, stage = loaded
    if step is None:  # pragma: no cover - every step event names its step
        return []
    name, status, said = stage["name"], event.payload["status"], event.payload
    variant, title, link = status, f"{key}: {name} waits for {WAITS.get(status)}", "/approvals"
    if event.type == READY and said["assignee"] is None:
        variant, title, link = "unassigned", f"{key}: no agent can take {name}", f"/t/{key}"
    elif event.type == READY:
        variant = "answered" if said["answered"] and status == "running" else "ready"
        title, link = f"{key}: {name} is yours", f"/t/{key}"
    params = {"page": f"{key} {ticket.title}", "stage": name, "variant": variant}
    out = []
    for raw in event.payload.get("users", []):
        user_id = uuid.UUID(raw)
        if await can_see_ticket(db, await _user(db, user_id), ticket.id):
            out.append(Notice(user_id, "flow", title, "", link, params))
    return out


async def _user(db: AsyncSession, user_id: uuid.UUID) -> User:
    user = await db.get(User, user_id)
    if user is None:  # pragma: no cover - users are deactivated, not deleted
        raise LookupError(user_id)
    return user


async def _public(db: AsyncSession, event: OutboxEvent, name: str) -> list[PublicEvent]:
    loaded = await _load(db, event)
    if loaded is None or loaded[2].security_level_id is not None:
        return []
    run, step, _, key, stage = loaded
    said = event.payload
    flow = await db.scalar(select(Flow.slug).where(Flow.id == run.version.flow_id))
    actor = await db.get(User, event.actor_id) if event.actor_id else None
    url = get_settings().base_url.rstrip("/") + f"/t/{key}"
    data: dict[str, Any] = {
        "ticket": {"key": key, "url": url},
        "flow": flow,
        "run": str(run.id),
        "stage": stage or None,
        "step": {"number": said["number"], "status": said["status"]} if step else None,
        "assignee": said["assignee"],
        "run_status": said["run_status"],
        "actor": actor.handle if actor else None,
    }
    if name == "flow.run_finished":
        summary = f"{key}: the flow {flow} ended ({said['run_status']})"
    elif name == "flow.step_waiting":
        summary = f"{key}: {stage['name']} waits for {WAITS.get(said['status'], 'a decision')}"
    else:
        summary = f"{key}: {stage.get('name')} is ready for @{data['assignee'] or 'nobody'}"
    project = key.rsplit("-", 1)[0]
    return [PublicEvent(name, data, {"app": APP, "project": project}, summary, url)]


@events.publisher(APP, READY)
async def _ready_out(db: AsyncSession, event: OutboxEvent) -> list[PublicEvent]:
    return await _public(db, event, "flow.step_ready")


@events.publisher(APP, WAITING)
async def _waiting_out(db: AsyncSession, event: OutboxEvent) -> list[PublicEvent]:
    return await _public(db, event, "flow.step_waiting")


@events.publisher(APP, FINISHED)
async def _finished_out(db: AsyncSession, event: OutboxEvent) -> list[PublicEvent]:
    return await _public(db, event, "flow.run_finished")
