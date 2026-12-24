"""Flows (RAD-113): global templates and each project's own flows, with versions.

Pass ?project=KEY to work in a project: its own flows plus the templates it has not
overridden. Without it, the calls are about the global templates.
"""

from typing import Annotated, Literal

from fastapi import APIRouter, Query

from radicle.docket.api.schemas.flow_runs import FlowRunOut
from radicle.docket.api.schemas.flows import (
    FlowCopy,
    FlowCostOut,
    FlowCreate,
    FlowDetail,
    FlowDraft,
    FlowOut,
    FlowPromptOut,
    FlowRunNow,
    FlowTriggerIn,
    FlowTriggerOut,
    FlowVersionDetail,
    FlowVersionOut,
    FlowWorkflowOut,
)
from radicle.docket.services import flow_costs, flow_prompt, flow_triggers, flows
from radicle.docket.services.access import project_access
from radicle.platform.api.deps import CurrentPrincipal, Db, LinkBase
from radicle.platform.services import audit

router = APIRouter(tags=["flows"])

ProjectKey = Annotated[
    str | None, Query(description="Project key; leave out for the global templates")
]
InProject = Annotated[str, Query(description="The project it runs in")]


@router.get("/flows", response_model=list[FlowOut])
async def list_flows(
    principal: CurrentPrincipal, db: Db, project: ProjectKey = None
) -> list[FlowOut]:
    """The project's flows and the templates it has not overridden, by name."""
    return [FlowOut.build(v) for v in await flows.list_flows(db, principal.user, project)]


@router.post("/flows", response_model=FlowDetail, status_code=201)
async def create_flow(body: FlowCreate, principal: CurrentPrincipal, db: Db) -> FlowDetail:
    """A new flow as draft v1. With project and based_on, the project's copy of a template."""
    view = await flows.create_flow(db, principal.user, **body.model_dump())
    audit.record(
        db,
        principal.user,
        "flow.create",
        target_type="flow",
        target_id=view.flow.slug,
        project_id=view.flow.project_id,
    )
    return FlowDetail.build(view)


@router.get("/flows/{slug}", response_model=FlowDetail)
async def get_flow(
    slug: str, principal: CurrentPrincipal, db: Db, project: ProjectKey = None
) -> FlowDetail:
    """The project's own flow, or else the global template with that slug."""
    return FlowDetail.build(await flows.get_flow(db, principal.user, slug, project))


@router.post("/flows/{slug}/copy", response_model=FlowDetail, status_code=201)
async def copy_flow(
    slug: str, body: FlowCopy, principal: CurrentPrincipal, db: Db, project: ProjectKey = None
) -> FlowDetail:
    """The same steps as another flow: in a project, or as a template everyone can use (only
    instance admins make those)."""
    source = await flows.get_flow(db, principal.user, slug, project)
    view = await flows.copy_flow(
        db, principal.user, source, name=body.name, to=body.to, live=body.publish
    )
    audit.record(
        db,
        principal.user,
        "flow.create",
        target_type="flow",
        target_id=view.flow.slug,
        project_id=view.flow.project_id,
        copy_of=slug,
    )
    return FlowDetail.build(view)


@router.get("/flows/{slug}/prompt", response_model=FlowPromptOut)
async def get_flow_prompt(
    slug: str,
    principal: CurrentPrincipal,
    db: Db,
    base: LinkBase,
    ticket: Annotated[str, Query(description="The ticket to work on, e.g. PA-4")],
    lang: Literal["en", "es"] = "en",
) -> FlowPromptOut:
    """The flow with a ticket in it, as a prompt for your Claude, Codex or agent."""
    text = await flow_prompt.for_ticket(db, principal.user, slug, ticket, base_url=base, lang=lang)
    return FlowPromptOut(text=text)


@router.get("/flows/{slug}/trigger", response_model=FlowTriggerOut)
async def get_flow_trigger(
    slug: str, principal: CurrentPrincipal, db: Db, project: InProject
) -> FlowTriggerOut:
    """What starts the flow in the project: a person, a time or something on GitHub."""
    return FlowTriggerOut.build(await flow_triggers.get(db, principal.user, slug, project))


@router.put("/flows/{slug}/trigger", response_model=FlowTriggerOut)
async def set_flow_trigger(
    slug: str, body: FlowTriggerIn, principal: CurrentPrincipal, db: Db, project: InProject
) -> FlowTriggerOut:
    """Say what starts the flow. A project admin does it, and what it starts, it starts with
    their permissions: a ticket with the flow running, for its agent to take."""
    user = principal.user
    trigger = await flow_triggers.save(db, user, slug, project, body.wanted())
    access = await project_access(db, user, project)
    audit.record(
        db,
        user,
        "flow.trigger",
        target_type="flow",
        target_id=slug,
        project_id=access.project.id,
        kind=body.kind,
    )
    return FlowTriggerOut.build(trigger)


@router.post("/flows/{slug}/run", response_model=FlowRunOut, status_code=201)
async def run_flow_now(
    slug: str, body: FlowRunNow, principal: CurrentPrincipal, db: Db, project: InProject
) -> FlowRunOut:
    """Start the flow by hand, on a ticket or on a new one. Its first stage waits for its
    agent, who takes it over MCP."""
    view = await flow_triggers.run_now(
        db,
        principal.user,
        slug,
        project,
        ticket=body.ticket,
        title=body.title,
        area=body.area,
        changes={stage: change.patch() for stage, change in body.changes.items()},
    )
    return FlowRunOut.build(view)


@router.get("/flows/{slug}/cost", response_model=FlowCostOut)
async def get_flow_cost(
    slug: str,
    principal: CurrentPrincipal,
    db: Db,
    project: InProject,
    ticket: Annotated[str | None, Query(description="The ticket it would run on")] = None,
) -> FlowCostOut:
    """What running it may take, in minutes of your agents and in tokens."""
    cost = await flow_costs.estimate(db, principal.user, slug, project, ticket)
    return FlowCostOut.build(cost)


@router.get("/flows/{slug}/versions/{number}", response_model=FlowVersionDetail)
async def get_flow_version(
    slug: str, number: int, principal: CurrentPrincipal, db: Db, project: ProjectKey = None
) -> FlowVersionDetail:
    view = await flows.get_flow(db, principal.user, slug, project)
    return FlowVersionDetail.build(flows.get_version(view, number))


@router.post("/flows/{slug}/versions", response_model=FlowVersionDetail)
async def save_flow_draft(
    slug: str, body: FlowDraft, principal: CurrentPrincipal, db: Db, project: ProjectKey = None
) -> FlowVersionDetail:
    """Save a draft: the newest version if it is a draft, else a new one."""
    view = await flows.editable(db, principal.user, slug, project)
    version = await flows.save_draft(
        db, view, principal.user, body.definition, body.note, since=body.since
    )
    audit.record(
        db,
        principal.user,
        "flow.draft",
        target_type="flow",
        target_id=slug,
        project_id=view.flow.project_id,
        version=version.number,
    )
    return FlowVersionDetail.build(version)


@router.post("/flows/{slug}/versions/{number}/publish", response_model=FlowVersionOut)
async def publish_flow_version(
    slug: str, number: int, principal: CurrentPrincipal, db: Db, project: ProjectKey = None
) -> FlowVersionOut:
    """Publish a draft; tickets follow it from now on. A person who is a project admin
    (or an instance admin, for a template) publishes."""
    view = await flows.editable(db, principal.user, slug, project)
    version = await flows.publish(
        db, view, flows.get_version(view, number), principal.user, project
    )
    audit.record(
        db,
        principal.user,
        "flow.publish",
        target_type="flow",
        target_id=slug,
        project_id=view.flow.project_id,
        version=number,
    )
    return FlowVersionOut.build(version)


@router.get("/flows/{slug}/workflow", response_model=FlowWorkflowOut)
async def get_flow_workflow(
    slug: str,
    principal: CurrentPrincipal,
    db: Db,
    project: ProjectKey = None,
    version: Annotated[int | None, Query(ge=1, description="Defaults to the published one")] = None,
) -> FlowWorkflowOut:
    """The flow as a ticket workflow: To Do, a status per stage, Done, and a transition per
    edge, with each stage's gate and each loop's limit."""
    view = await flows.get_flow(db, principal.user, slug, project)
    chosen, fw = flows.workflow_of(view, version)
    return FlowWorkflowOut.build(slug, chosen, fw)
