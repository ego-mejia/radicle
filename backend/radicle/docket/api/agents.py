"""The Agents screen: each agent's department, role and color, and its
standing tasks (ADR 0049).

Everyone signed in may read them, since agents are assignable like people. Changing them
is for instance admins. Creating an agent and its MCP tools stay in /agents and /users.
"""

from uuid import UUID

from fastapi import APIRouter, Response

from radicle.docket.api.schemas.agents import (
    AgentChangeOut,
    AgentFolderOut,
    AgentOut,
    AgentProfilePatch,
    AgentTaskCreate,
    AgentTaskOut,
    AgentTaskPatch,
    FolderFileOut,
    PromptVersionCreate,
    PromptVersionOut,
)
from radicle.docket.services import agent_folder, agent_history, agents, prompts
from radicle.platform.api.deps import CurrentPrincipal, Db, InstanceAdmin
from radicle.platform.services import audit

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
    before = AgentOut.from_view(agent).model_dump(include={"department", "role", "color", "sprout"})
    changes = agents.ProfileChanges(
        department=body.department,
        role=body.role,
        set_color="color" in body.model_fields_set,
        color=body.color,
        set_sprout="sprout" in body.model_fields_set,
        sprout=body.sprout,
    )
    out = AgentOut.from_view(await agents.update_profile(db, agent, changes))
    audit.record(
        db,
        admin,
        "agent.profile_update",
        target_type="user",
        target_id=agent.user.handle,
        before=before,
        after=out.model_dump(include={"department", "role", "color", "sprout"}),
    )
    return out


@router.get("/agents/{handle}/history", response_model=list[AgentChangeOut])
async def get_agent_history(handle: str, _: CurrentPrincipal, db: Db) -> list[AgentChangeOut]:
    """What changed in the agent and who did it, newest first: its skills, prompt, permissions,
    look and tasks."""
    agent = await agents.get_agent(db, handle)
    return [AgentChangeOut.model_validate(c) for c in await agent_history.of(db, agent.user)]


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


@router.get("/agents/{handle}/prompt-versions", response_model=list[PromptVersionOut])
async def list_prompt_versions(handle: str, _: CurrentPrincipal, db: Db) -> list[PromptVersionOut]:
    """Every version of the agent's prompt, newest first. `in_use` marks the one it loads."""
    agent = await agents.get_agent(db, handle)
    versions = await prompts.list_versions(db, agent.user)
    current = prompts.in_use(versions)
    return [PromptVersionOut.build(v, in_use=v is current) for v in versions]


@router.post("/agents/{handle}/prompt-versions", response_model=PromptVersionOut, status_code=201)
async def propose_prompt_version(
    handle: str, body: PromptVersionCreate, principal: CurrentPrincipal, db: Db
) -> PromptVersionOut:
    """Propose a new version. It waits in Por aprobar until a person decides."""
    agent = await agents.get_agent(db, handle)
    version = await prompts.propose(db, agent.user, principal.user, body=body.body, note=body.note)
    audit.record(
        db,
        principal.user,
        "agent.prompt_propose",
        target_type="user",
        target_id=agent.user.handle,
        version=version.number,
        note=version.note,
    )
    return PromptVersionOut.build(version, in_use=False)


async def _decide(
    handle: str, number: int, principal: CurrentPrincipal, db: Db, *, approve: bool
) -> PromptVersionOut:
    agent = await agents.get_agent(db, handle)
    version = await prompts.get_version(db, agent.user, number)
    version = await prompts.decide(db, version, principal.user, approve=approve)
    audit.record(
        db,
        principal.user,
        "agent.prompt_approve" if approve else "agent.prompt_reject",
        target_type="user",
        target_id=agent.user.handle,
        version=number,
    )
    current = prompts.in_use(await prompts.list_versions(db, agent.user))
    return PromptVersionOut.build(version, in_use=version is current)


@router.post("/agents/{handle}/prompt-versions/{number}/approve", response_model=PromptVersionOut)
async def approve_prompt_version(
    handle: str, number: int, principal: CurrentPrincipal, db: Db
) -> PromptVersionOut:
    """The agent loads this version from now on. Only a person who administers the instance."""
    return await _decide(handle, number, principal, db, approve=True)


@router.post("/agents/{handle}/prompt-versions/{number}/reject", response_model=PromptVersionOut)
async def reject_prompt_version(
    handle: str, number: int, principal: CurrentPrincipal, db: Db
) -> PromptVersionOut:
    return await _decide(handle, number, principal, db, approve=False)


@router.get("/agents/{handle}/folder", response_model=AgentFolderOut)
async def get_agent_folder(handle: str, _: CurrentPrincipal, db: Db) -> AgentFolderOut:
    """The agent as an ICM folder: prompt, approved skills, permissions, tasks and evals.

    Claude, Codex or any MCP client opens it to work as the agent; Radicle never runs it.
    """
    folder = await agent_folder.export_folder(db, handle)
    return AgentFolderOut(
        root=folder.root,
        files=[FolderFileOut(path=f.path, content=f.content) for f in folder.files],
    )


@router.get(
    "/agents/{handle}/folder.zip",
    response_class=Response,
    responses={200: {"content": {"application/zip": {}}, "description": "The folder as a zip"}},
)
async def download_agent_folder(handle: str, _: CurrentPrincipal, db: Db) -> Response:
    """The same folder as a zip whose entries sit under `<handle>/`."""
    folder = await agent_folder.export_folder(db, handle)
    return Response(
        agent_folder.to_zip(folder),
        media_type="application/zip",
        headers={"Content-Disposition": f'attachment; filename="{folder.root}.zip"'},
    )
