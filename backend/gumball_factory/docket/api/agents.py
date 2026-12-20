"""The Agents screen: each agent's department, role and color, and its
standing tasks (ADR 0049).

Everyone signed in may read them, since agents are assignable like people. Changing them
is for instance admins. Creating an agent and its MCP tools stay in /agents and /users.
"""

from uuid import UUID

from fastapi import APIRouter, Response

from gumball_factory.docket.api.schemas.agents import (
    AgentOut,
    AgentProfilePatch,
    AgentTaskCreate,
    AgentTaskOut,
    AgentTaskPatch,
)
from gumball_factory.docket.services import agents
from gumball_factory.platform.api.deps import CurrentPrincipal, Db, InstanceAdmin
from gumball_factory.platform.services import audit

router = APIRouter(tags=["agents"])


@router.get("/agents", response_model=list[AgentOut])
async def list_agents(_: CurrentPrincipal, db: Db) -> list[AgentOut]:
    """Every agent with its department, role and color."""
    return [AgentOut.from_view(v) for v in await agents.list_agents(db)]


@router.get("/agents/{handle}", response_model=AgentOut)
async def get_agent(handle: str, _: CurrentPrincipal, db: Db) -> AgentOut:
    return AgentOut.from_view(await agents.get_agent(db, handle))


@router.patch("/agents/{handle}", response_model=AgentOut)
async def patch_agent(
    handle: str, body: AgentProfilePatch, admin: InstanceAdmin, db: Db
) -> AgentOut:
    agent = await agents.get_agent(db, handle)
    before = AgentOut.from_view(agent).model_dump(include={"department", "role", "color"})
    changes = agents.ProfileChanges(
        department=body.department,
        role=body.role,
        set_color="color" in body.model_fields_set,
        color=body.color,
    )
    out = AgentOut.from_view(await agents.update_profile(db, agent, changes))
    audit.record(
        db,
        admin,
        "agent.profile_update",
        target_type="user",
        target_id=agent.user.handle,
        before=before,
        after=out.model_dump(include={"department", "role", "color"}),
    )
    return out


@router.get("/agents/{handle}/tasks", response_model=list[AgentTaskOut])
async def list_agent_tasks(handle: str, _: CurrentPrincipal, db: Db) -> list[AgentTaskOut]:
    """The agent's standing tasks, in order."""
    agent = await agents.get_agent(db, handle)
    return [AgentTaskOut.model_validate(t) for t in await agents.list_tasks(db, agent.user)]


@router.post("/agents/{handle}/tasks", response_model=AgentTaskOut, status_code=201)
async def add_agent_task(
    handle: str, body: AgentTaskCreate, admin: InstanceAdmin, db: Db
) -> AgentTaskOut:
    agent = await agents.get_agent(db, handle)
    task = await agents.add_task(db, agent.user, trigger=body.trigger, action=body.action)
    out = AgentTaskOut.model_validate(task)
    audit.record(
        db,
        admin,
        "agent.task_add",
        target_type="user",
        target_id=agent.user.handle,
        after=out.model_dump(mode="json"),
    )
    return out


@router.patch("/agents/{handle}/tasks/{task_id}", response_model=AgentTaskOut)
async def patch_agent_task(
    handle: str, task_id: UUID, body: AgentTaskPatch, admin: InstanceAdmin, db: Db
) -> AgentTaskOut:
    agent = await agents.get_agent(db, handle)
    task = await agents.get_task(db, agent.user, task_id)
    before = AgentTaskOut.model_validate(task).model_dump(mode="json")
    task = await agents.update_task(
        db, task, trigger=body.trigger, action=body.action, enabled=body.enabled
    )
    out = AgentTaskOut.model_validate(task)
    audit.record(
        db,
        admin,
        "agent.task_update",
        target_type="user",
        target_id=agent.user.handle,
        before=before,
        after=out.model_dump(mode="json"),
    )
    return out


@router.delete("/agents/{handle}/tasks/{task_id}", status_code=204)
async def delete_agent_task(handle: str, task_id: UUID, admin: InstanceAdmin, db: Db) -> Response:
    agent = await agents.get_agent(db, handle)
    task = await agents.get_task(db, agent.user, task_id)
    before = AgentTaskOut.model_validate(task).model_dump(mode="json")
    await agents.delete_task(db, task)
    audit.record(
        db,
        admin,
        "agent.task_delete",
        target_type="user",
        target_id=agent.user.handle,
        before=before,
    )
    return Response(status_code=204)
