"""Import a .radicle file (ADR 0054, D5). What it brings waits in To approve: nobody approves
anything here. Importing the same file twice changes nothing the second time."""

import json
import re
from dataclasses import dataclass, field
from typing import Any, Literal

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from radicle.docket.db.models import (
    AgentProfile,
    PromptStatus,
    Skill,
    SkillAssignment,
    SkillStatus,
    User,
    UserKind,
)
from radicle.docket.services import (
    agents,
    bundle_format,
    custom_tours,
    custom_views,
    prompt_evals,
    prompts,
    skills,
)
from radicle.docket.services.bundle_format import Bundle
from radicle.platform import mcp_tools
from radicle.platform.errors import Conflict, Forbidden, NotFound, ValidationFailed
from radicle.platform.services import users

Action = Literal["create", "update", "unchanged"]
_KEPT = (SkillStatus.in_review, SkillStatus.approved)
_HEX = re.compile(r"^#[0-9a-fA-F]{6}$")


@dataclass
class Item:
    kind: str  # agent, prompt, skill, view or tour
    ref: str  # its handle or slug here
    name: str
    action: Action
    version: int | None = None  # the version waiting in To approve, or the same one
    new_tasks: int = 0
    new_cases: int = 0


@dataclass
class Notice:
    code: str
    items: list[str] = field(default_factory=list)


@dataclass
class Plan:
    kind: str
    name: str
    version: int | None
    radicle_version: str | None
    exported_at: str | None
    files: list[str]
    imported: bool
    items: list[Item] = field(default_factory=list)
    warnings: list[Notice] = field(default_factory=list)


def _invalid(message: str) -> ValidationFailed:
    return ValidationFailed(
        message, code="invalid_bundle", errors=[{"field": "file", "message": message}]
    )


def _one(bundle: Bundle, kind: str) -> dict[str, Any]:
    entries: list[dict[str, Any]] = [e for e in bundle.manifest["contents"] if e["kind"] == kind]
    if len(entries) != 1:
        raise _invalid(f"A {kind} file carries one {kind}; this one has {len(entries)}.")
    return entries[0]


def _note(bundle: Bundle) -> str:
    """What a reviewer sees in To approve: where the version came from."""
    m = bundle.manifest
    version = f" v{m['version']}" if m.get("version") else ""
    return f"{m.get('name') or ''}{version} · .radicle (Radicle {m.get('radicle_version')})"


def _same_files(a: list[dict[str, Any]], b: list[dict[str, str]]) -> bool:
    return sorted((str(f["path"]), str(f["content"])) for f in a) == sorted(
        (f["path"], f["content"]) for f in b
    )


async def _skill(
    db: AsyncSession, by: User, bundle: Bundle, entry: dict[str, Any], *, dry: bool
) -> Item:
    """By slug: a new skill, the same files (nothing to do), or a version in review."""
    slug = str(entry["ref"])
    prefix = f"skills/{slug}/"
    found = [
        {"path": path.removeprefix(prefix), "content": content}
        for path, content in sorted(bundle.files.items())
        if path.startswith(prefix)
    ]
    if not found:
        raise _invalid(f"The file carries the skill {slug} but not its folder {prefix}.")
    files = skills.check_files(found)
    skill = await db.scalar(select(Skill).where(Skill.slug == slug))
    if skill is None:
        name = str(entry.get("name") or slug)
        if not dry:
            view = await skills.create_skill(
                db,
                by,
                slug=slug,
                name=name,
                description=str(entry.get("description") or ""),
                when_to_use=str(entry.get("when_to_use") or ""),
                project=None,
                files=files,
            )
            await skills.propose_files(db, view, by, files, _note(bundle))
        return Item("skill", slug, name, "create", 1)
    view = await skills.get_skill(db, slug)
    same = next(
        (v for v in view.versions if v.status in _KEPT and _same_files(v.files, files)), None
    )
    if same is not None:
        return Item("skill", slug, skill.name, "unchanged", same.number)
    latest = view.latest
    pending = latest is not None and latest.status in (SkillStatus.draft, SkillStatus.in_review)
    number = (latest.number if latest else 0) + (0 if pending else 1)
    if not dry:
        number = (await skills.propose_files(db, view, by, files, _note(bundle))).number
    return Item("skill", slug, skill.name, "update", number)


def _prompt_body(bundle: Bundle) -> str:
    text = bundle.files.get("prompt/PROMPT.md")
    if text is None:
        raise _invalid("The file carries a prompt but not prompt/PROMPT.md.")
    if text.startswith("---\n") and (end := text.find("\n---\n", 4)) != -1:
        text = text[end + 5 :]  # the version's data, as the agent's folder writes it
    body = text.strip()
    if not body or len(body) > prompts.MAX_BODY:
        raise _invalid(f"prompt/PROMPT.md needs between 1 and {prompts.MAX_BODY} characters.")
    return body


async def _target(db: AsyncSession, handle: str) -> User:
    handle = handle.strip().lstrip("@").lower()
    agent = await db.scalar(select(User).where(User.handle == handle, User.kind == UserKind.agent))
    if agent is None:
        raise NotFound(
            f"No agent @{handle} here to take this prompt. Import the agent's .radicle file "
            "first, or choose another agent.",
            code="agent_not_found",
        )
    return agent


async def _prompt(db: AsyncSession, by: User, bundle: Bundle, agent: User, *, dry: bool) -> Item:
    """The same text as a kept version (nothing to do), new text for the proposal that still
    waits, or a new proposed version."""
    body = _prompt_body(bundle)
    prompts.may_propose(agent, by)
    versions = await prompts.list_versions(db, agent)

    def item(action: Action, number: int) -> Item:
        return Item("prompt", agent.handle, agent.display_name, action, number)

    kept = (v for v in versions if v.status is not PromptStatus.rejected and v.body == body)
    if same := next(kept, None):
        return item("unchanged", same.number)
    latest = next(iter(versions), None)
    if latest is not None and latest.status is PromptStatus.proposed:
        if not dry:
            await prompts.revise(db, latest, by, body=body, note=_note(bundle))
        return item("update", latest.number)
    if dry:
        return item("create", (latest.number if latest else 0) + 1)
    version = await prompts.propose(db, agent, by, body=body, note=_note(bundle))
    return item("create", version.number)


def _agent_json(bundle: Bundle) -> dict[str, Any]:
    try:
        data = json.loads(bundle.files["agent.json"])
    except (KeyError, ValueError):
        data = None
    if not isinstance(data, dict) or not isinstance(data.get("agent"), dict):
        raise _invalid("The file carries an agent but no valid agent.json.")
    return data


def _texts(rows: Any, *keys: str) -> list[dict[str, Any]]:
    """The rows of agent.json that have every key as text; anything else is left out."""
    rows = rows if isinstance(rows, list) else []
    return [r for r in rows if isinstance(r, dict) and all(isinstance(r.get(k), str) for k in keys)]


def _profile(profile: AgentProfile | None, a: dict[str, Any]) -> agents.ProfileChanges | None:
    """The profile the file brings, or None when it is the same one."""
    color, sprout = a.get("color"), a.get("sprout")
    color = color.upper() if isinstance(color, str) and _HEX.match(color) else None
    sprout = sprout if sprout in agents.SPROUTS else agents.sprout_of(profile)
    want = (str(a.get("department") or ""), str(a.get("role") or ""), color, sprout)
    have = (
        (profile.department, profile.role, profile.color, agents.sprout_of(profile))
        if profile
        else ("", "", None, "leaves")
    )
    if want == have:
        return None
    return agents.ProfileChanges(
        department=want[0],
        role=want[1],
        set_color=True,
        color=color,
        set_sprout=True,
        sprout=sprout,
    )


def _tool_set(tools: list[str] | None) -> frozenset[str] | None:
    """None is every tool; an empty list, none."""
    return None if tools is None else frozenset(tools)


async def _agent(
    db: AsyncSession, by: User, bundle: Bundle, plan: Plan, *, dry: bool
) -> tuple[Item, User | None]:
    """By handle: a new agent without tokens, or the same one with its profile updated and the
    tasks and eval cases it lacks. Its MCP permissions are set only when it is new."""
    if by.kind is not UserKind.human or not by.is_instance_admin:
        raise Forbidden(
            "Only an instance admin imports an agent: it creates or changes an agent here. "
            "Ask one, or share its prompt and skills one by one.",
            code="bundle_agent_forbidden",
        )
    data = _agent_json(bundle)
    a, handle = data["agent"], str(_one(bundle, "agent")["ref"]).lower()
    user = await db.scalar(select(User).where(User.handle == handle))
    if user is not None and user.kind is not UserKind.agent:
        raise Conflict(
            f"@{handle} is a person here, not an agent. Rename the agent where it came from "
            "and share it again.",
            code="handle_taken",
        )
    raw = a.get("mcp_tools")
    known = mcp_tools.known()
    tools = [t for t in raw if t in known] if isinstance(raw, list) else None
    if unknown := sorted(set(raw if isinstance(raw, list) else []) - set(known)):
        plan.warnings.append(Notice("unknown_tools", unknown))
    tasks = _texts(data.get("tasks"), "trigger", "action")
    cases = _texts(data.get("eval_cases"), "name", "input")
    profile = None
    if user is not None:
        profile = (await agents.get_agent(db, handle)).profile
        have = {(t.trigger, t.action) for t in await agents.list_tasks(db, user)}
        tasks = [t for t in tasks if (t["trigger"], t["action"]) not in have]
        names = {c.name for c in await prompt_evals.list_cases(db, user)}
        cases = [c for c in cases if c["name"] not in names]
        if _tool_set(tools) != _tool_set(user.mcp_tools):
            plan.warnings.append(Notice("permissions_kept"))
        room = agents.MAX_TASKS - len(have)
    else:
        room = agents.MAX_TASKS
    if len(tasks) > room:
        plan.warnings.append(Notice("too_many_tasks", [str(len(tasks) - room)]))
        tasks = tasks[:room]
    changes = _profile(profile, a)
    name = user.display_name if user else str(a.get("display_name") or handle)
    action: Action = (
        "create" if user is None else "update" if changes or tasks or cases else "unchanged"
    )
    item = Item("agent", handle, name, action, None, len(tasks), len(cases))
    if dry:
        return item, user
    if user is None:
        user = await users.create_agent_user(db, handle=handle, display_name=name, mcp_tools=tools)
    if changes:
        await agents.update_profile(db, agents.AgentView(user, profile), changes)
    for t in tasks:
        task = await agents.add_task(db, user, trigger=t["trigger"], action=t["action"])
        if t.get("enabled") is False:
            await agents.update_task(db, task, enabled=False)
    for c in cases:
        expected = str(c.get("expected") or "")
        await prompt_evals.add_case(
            db, user, by, name=c["name"], input=c["input"], expected=expected
        )
    return item, user


async def _import_agent(
    db: AsyncSession, by: User, bundle: Bundle, plan: Plan, *, dry: bool
) -> None:
    """The agent, then its prompt in use, then each skill, assigned to it."""
    item, user = await _agent(db, by, bundle, plan, dry=dry)
    plan.items.append(item)
    contents = bundle.manifest["contents"]
    if any(e["kind"] == "prompt" for e in contents):
        if user is None:  # a preview of a new agent: its prompt would be v1
            _prompt_body(bundle)
            plan.items.append(Item("prompt", item.ref, item.name, "create", 1))
        else:
            plan.items.append(await _prompt(db, by, bundle, user, dry=dry))
    assigned: set[str] = set()
    if user is not None:
        rows = select(Skill.slug).join(SkillAssignment, SkillAssignment.skill_id == Skill.id)
        assigned = set(await db.scalars(rows.where(SkillAssignment.agent_id == user.id)))
    for entry in (e for e in contents if e["kind"] == "skill"):
        plan.items.append(await _skill(db, by, bundle, entry, dry=dry))
        if str(entry["ref"]) not in assigned:
            item.action = "update" if item.action == "unchanged" else item.action
            if not dry and user is not None:
                await skills.assign(
                    db, await skills.get_skill(db, str(entry["ref"])), user, on=True
                )


async def _view(db: AsyncSession, by: User, bundle: Bundle, *, dry: bool) -> Item:
    """A view of the person who imports it, that only they see. It asks this Radicle for its
    figures, so a project or a milestone it names may not be here: that block says so."""
    try:
        data = json.loads(bundle.files["view/view.json"])
    except (KeyError, ValueError):
        data = None
    keys = ("title", "description", "range", "query", "blocks")
    if not isinstance(data, dict) or not {"title", "blocks"} <= data.keys() <= set(keys):
        raise _invalid("The file carries a view but no valid view/view.json.")
    if data.get("range", "week") not in ("week", "month") or not all(
        isinstance(data.get(k) or "", str) for k in ("title", "description", "query")
    ):
        raise _invalid("view/view.json needs a title, a range (week or month) and its blocks.")
    d = custom_views.draft(**data)
    for view in await custom_views.list_views(db, by):
        if view.owner_id == by.id and custom_views.saved(view) == d:
            return Item("view", str(view.id), d.title, "unchanged")
    if dry:
        return Item("view", str(_one(bundle, "view")["ref"]), d.title, "create")
    made = await custom_views.add(db, by, d)
    return Item("view", str(made.id), d.title, "create")


async def _tour(db: AsyncSession, by: User, bundle: Bundle, *, dry: bool) -> Item:
    """A tour of the person who imports it, that only they see until they share it."""
    try:
        data = json.loads(bundle.files["tour/tour.json"])
    except (KeyError, ValueError):
        data = None
    keys = {"title", "description", "steps"}
    if (
        not isinstance(data, dict)
        or not {"title", "steps"} <= data.keys() <= keys
        or not all(isinstance(data.get(k) or "", str) for k in ("title", "description"))
    ):
        raise _invalid("The file carries a tour but no valid tour/tour.json.")
    d = custom_tours.draft(data["title"], data["steps"], data.get("description") or "")
    for tour in await custom_tours.list_tours(db, by):
        same = (tour.title, tour.description) == (d.title, d.description)
        if tour.owner_id == by.id and same and custom_tours.steps_of(tour) == d.steps:
            return Item("tour", str(tour.id), d.title, "unchanged")
    if dry:
        return Item("tour", str(_one(bundle, "tour")["ref"]), d.title, "create")
    made = await custom_tours.create(db, by, d, shared=False)
    return Item("tour", str(made.id), d.title, "create")


async def _import(db: AsyncSession, by: User, data: bytes, agent: str | None, *, dry: bool) -> Plan:
    bundle = bundle_format.unpack(data)
    m = bundle.manifest
    plan = Plan(
        kind=m["kind"],
        name=str(m.get("name") or ""),
        version=m["version"] if isinstance(m.get("version"), int) else None,
        radicle_version=str(m.get("radicle_version") or "") or None,
        exported_at=str(m.get("exported_at") or "") or None,
        files=sorted(bundle.files),
        imported=not dry,
    )
    if plan.kind == "agent":
        await _import_agent(db, by, bundle, plan, dry=dry)
    elif plan.kind == "prompt":
        target = await _target(db, agent or str(_one(bundle, "prompt")["ref"]))
        plan.items.append(await _prompt(db, by, bundle, target, dry=dry))
    elif plan.kind == "view":
        plan.items.append(await _view(db, by, bundle, dry=dry))
    elif plan.kind == "tour":
        plan.items.append(await _tour(db, by, bundle, dry=dry))
    else:
        plan.items.append(await _skill(db, by, bundle, _one(bundle, "skill"), dry=dry))
    return plan


async def preview(db: AsyncSession, by: User, data: bytes, *, agent: str | None = None) -> Plan:
    """What the file brings and what it would create, update or leave as it is. Writes nothing."""
    return await _import(db, by, data, agent, dry=True)


async def run(db: AsyncSession, by: User, data: bytes, *, agent: str | None = None) -> Plan:
    """Import it: each version waits in To approve. `agent` sends a prompt to another agent."""
    return await _import(db, by, data, agent, dry=False)
