"""The Agents screen: each agent's department, role and color (ADR 0049).

Everyone signed in may read them, since agents are assignable like people. Changing them
is for instance admins. Creating an agent and its MCP tools stay in /agents and /users.
"""

from fastapi import APIRouter

from gumball_factory.docket.api.schemas.agents import (
    AgentOut,
    AgentProfilePatch,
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
