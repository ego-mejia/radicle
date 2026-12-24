from dataclasses import asdict
from typing import Literal

from fastapi import APIRouter, Response

from radicle.docket.api import serializers as out
from radicle.docket.api.schemas.projects import (
    AreaCreate,
    AreaOut,
    AreaPatch,
    MilestoneCreate,
    MilestoneOut,
    MilestonePatch,
    MilestoneRecapOut,
)
from radicle.docket.api.schemas.tickets import UserRef
from radicle.docket.api.schemas.waves import (
    LoadOut,
    MilestoneWavesOut,
    PlanIn,
    PlanOut,
    TicketFlowOut,
    WaveLinkOut,
    WaveOut,
    WaveTicketOut,
)
from radicle.docket.api.ticket_views import status_ref, user_ref
from radicle.docket.db.models import MilestoneStatus
from radicle.docket.services import (
    milestone_recap,
    milestone_waves,
    planning,
    ticket_flows,
    ticket_plans,
    wave_blocks,
)
from radicle.docket.services.access import project_access
from radicle.platform.api.deps import CurrentPrincipal, Db
from radicle.platform.api.schemas import Page

router = APIRouter(prefix="/projects/{key}", tags=["areas and milestones"])


@router.get("/areas", response_model=Page[AreaOut])
async def list_areas(
    key: str, principal: CurrentPrincipal, db: Db, include_archived: bool = False
) -> Page[AreaOut]:
    access = await project_access(db, principal.user, key)
    areas = await planning.list_areas(db, access.project, include_archived=include_archived)
    return Page(items=[out.area_out(a) for a in areas])


@router.post("/areas", response_model=AreaOut, status_code=201)
async def create_area(key: str, body: AreaCreate, principal: CurrentPrincipal, db: Db) -> AreaOut:
    access = await project_access(
        db, principal.user, key, write=True, permission="project.settings"
    )
    area = await planning.create_area(
        db, access.project, name=body.name, color=body.color, icon=body.icon
    )
    return out.area_out(area)


@router.patch("/areas/{name}", response_model=AreaOut)
async def patch_area(
    key: str, name: str, body: AreaPatch, principal: CurrentPrincipal, db: Db
) -> AreaOut:
    """Rename, recolor, change the icon, reorder, or archive and restore with `archived`."""
    access = await project_access(
        db, principal.user, key, write=True, permission="project.settings"
    )
    area = await planning.get_area(db, access.project, name)
    changes = planning.AreaChanges(
        name=body.name,
        color=body.color,
        clear_color="color" in body.model_fields_set and body.color is None,
        icon=body.icon,
        clear_icon="icon" in body.model_fields_set and body.icon is None,
        position=body.position,
        archived=body.archived,
    )
    return out.area_out(await planning.update_area(db, access.project, area, changes))


@router.delete("/areas/{name}", status_code=204)
async def delete_area(key: str, name: str, principal: CurrentPrincipal, db: Db) -> Response:
    """Archives the area; tickets keep it but new tickets cannot use it."""
    access = await project_access(
        db, principal.user, key, write=True, permission="project.settings"
    )
    planning.archive_area(await planning.get_area(db, access.project, name))
    return Response(status_code=204)


@router.get("/milestones", response_model=Page[MilestoneOut])
async def list_milestones(
    key: str, principal: CurrentPrincipal, db: Db, status: MilestoneStatus | None = None
) -> Page[MilestoneOut]:
    """Milestones with ticket counts per status category, soonest target date first."""
    access = await project_access(db, principal.user, key)
    milestones = await planning.list_milestones(db, access.project, status=status)
    return Page(items=await out.milestones_out(db, milestones))


@router.post("/milestones", response_model=MilestoneOut, status_code=201)
async def create_milestone(
    key: str, body: MilestoneCreate, principal: CurrentPrincipal, db: Db
) -> MilestoneOut:
    access = await project_access(
        db, principal.user, key, write=True, permission="project.settings"
    )
    milestone = await planning.create_milestone(
        db,
        access.project,
        name=body.name,
        description_md=body.description_md,
        target_date=body.target_date,
    )
    return (await out.milestones_out(db, [milestone]))[0]


@router.get("/milestones/{name}", response_model=MilestoneOut)
async def get_milestone(key: str, name: str, principal: CurrentPrincipal, db: Db) -> MilestoneOut:
    access = await project_access(db, principal.user, key)
    milestone = await planning.get_milestone(db, access.project, name)
    return (await out.milestones_out(db, [milestone]))[0]


@router.get("/milestones/{name}/recap", response_model=MilestoneRecapOut)
async def get_milestone_recap(
    key: str, name: str, principal: CurrentPrincipal, db: Db
) -> MilestoneRecapOut:
    """Hours, tickets, people and days behind a milestone, for its celebration card."""
    access = await project_access(db, principal.user, key)
    milestone = await planning.get_milestone(db, access.project, name)
    r = await milestone_recap.recap(db, access.project, milestone)
    return MilestoneRecapOut(
        milestone=milestone.name,
        project_key=access.project.key,
        project_name=access.project.name,
        target_date=milestone.target_date,
        complete=r.complete,
        on_time=r.on_time,
        tickets=r.tickets,
        done=r.done,
        tasks=r.by_type.get("task", 0),
        bugs=r.by_type.get("bug", 0),
        ideas=r.by_type.get("draft", 0),
        minutes_logged=r.minutes_logged,
        comments=r.comments,
        humans=r.humans,
        agents=r.agents,
        people=[
            UserRef(handle=u.handle, display_name=u.display_name, kind=u.kind) for u in r.people
        ],
        started_at=r.started_at,
        finished_at=r.finished_at,
        days=r.days,
    )


@router.patch("/milestones/{name}", response_model=MilestoneOut)
async def patch_milestone(
    key: str, name: str, body: MilestonePatch, principal: CurrentPrincipal, db: Db
) -> MilestoneOut:
    """Edit, close (`status: closed`) or reopen (`status: open`)."""
    access = await project_access(
        db, principal.user, key, write=True, permission="project.settings"
    )
    milestone = await planning.get_milestone(db, access.project, name)
    changes = planning.MilestoneChanges(
        name=body.name,
        description_md=body.description_md,
        target_date=body.target_date,
        clear_target_date="target_date" in body.model_fields_set and body.target_date is None,
        status=body.status,
        position=body.position,
    )
    milestone = await planning.update_milestone(db, access.project, milestone, changes)
    return (await out.milestones_out(db, [milestone]))[0]


@router.get("/milestones/{name}/waves", response_model=MilestoneWavesOut)
async def get_milestone_waves(
    key: str, name: str, principal: CurrentPrincipal, db: Db, lang: Literal["en", "es"] = "en"
) -> MilestoneWavesOut:
    """The milestone's tickets in waves, from their blocking links: what can be done at the
    same time and what waits. Move one by changing its `wave`; null follows its links."""
    access = await project_access(db, principal.user, key)
    milestone = await planning.get_milestone(db, access.project, name)
    found = await milestone_waves.milestone_waves(db, principal.user, access.project, milestone)
    return MilestoneWavesOut(
        project=access.project.key,
        milestone=milestone.name,
        current=found.current,
        total=LoadOut(**asdict(found.total)),
        waves=[
            WaveOut(
                wave=w.number,
                current=w.number == found.current,
                load=LoadOut(**asdict(w.load)),
                tickets=[_wave_ticket(t) for t in w.tickets],
            )
            for w in found.waves
        ],
        links=[WaveLinkOut(id=str(x.link), source=x.source, target=x.target) for x in found.links],
        blocks=wave_blocks.blocks(found, lang),
    )


def _wave_ticket(row: milestone_waves.WaveTicket) -> WaveTicketOut:
    t = row.ticket
    return WaveTicketOut(
        key=row.key,
        title=t.title,
        type=t.type,
        status=status_ref(t.status),
        assignee=user_ref(t.assignee) if t.assignee else None,
        hours=None if t.estimate_hours is None else float(t.estimate_hours),
        minutes=t.agent_minutes,
        minutes_max=t.agent_minutes_max,
        moved=row.moved,
        blocked_by=row.blocked_by,
        early=row.early,
        flow=_flow(row.flow) if row.flow else None,
        version=t.version,
    )


def _flow(f: ticket_flows.TicketFlow) -> TicketFlowOut:
    return TicketFlowOut(**(asdict(f) | {"run": str(f.run)}), waiting=f.waiting)


@router.post("/milestones/{name}/tickets", response_model=PlanOut, status_code=201)
async def create_plan(
    key: str, name: str, body: PlanIn, principal: CurrentPrincipal, db: Db
) -> PlanOut:
    """Several tickets of a milestone at once, all or none. Each one waits for the ones before
    it, except the ones marked `parallel`, which go together."""
    access = await project_access(db, principal.user, key, write=True, permission="ticket.create")
    milestone = await planning.get_milestone(db, access.project, name)
    rows = [ticket_plans.PlanRow(**t.model_dump()) for t in body.tickets]
    made = await ticket_plans.create(db, access, milestone, rows, first_wave=body.first_wave)
    new = {t.id for t in made}
    found = await milestone_waves.milestone_waves(db, principal.user, access.project, milestone)
    placed = [(w.number, t) for w in found.waves for t in w.tickets if t.ticket.id in new]
    return PlanOut(
        tickets=[_wave_ticket(t) for _, t in placed], waves={t.key: n for n, t in placed}
    )
