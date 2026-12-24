"""The agents that come with Radicle (ADR 0056): a catalog of folders, loaded as data.

Each folder of `builtin_agents/` is one agent, shaped like the folder `export_agent` writes
(ADR 0052): `agent.json`, `prompt/PROMPT.md` and `skills/<slug>/`. Adding an agent is adding a
folder. Radicle never runs them: the owner's Claude or Codex works as them over MCP.
"""

import json
import logging
import re
from dataclasses import dataclass
from pathlib import Path
from typing import Any

from sqlalchemy import select, text
from sqlalchemy.ext.asyncio import AsyncSession

from radicle import __version__
from radicle.docket.db.models import (
    AgentProfile,
    AgentTask,
    PromptEvalCase,
    PromptStatus,
    PromptVersion,
    Skill,
    SkillAssignment,
    SkillStatus,
    SkillVersion,
    User,
    UserKind,
    utcnow,
)
from radicle.docket.services import agents, prompts, skills
from radicle.docket.services.prompt_evals import MAX_CASES
from radicle.platform import mcp_tools
from radicle.platform.db.session import get_sessionmaker
from radicle.platform.errors import ProblemError
from radicle.platform.services.validation import normalize_display_name, normalize_handle

log = logging.getLogger(__name__)

CATALOG_DIR = Path(__file__).resolve().parent.parent / "builtin_agents"
FORMAT, FORMAT_VERSION = "radicle-agent", 1
_KEY = re.compile(r"^[a-z0-9]+(-[a-z0-9]+)*$")
_FRONTMATTER = re.compile(r"\A---\n.*?\n---\n", re.DOTALL)
# Two app processes starting at once add each agent only once.
_LOCK_KEY = 0x5AD1A6E

# Besides every tool that only reads: commenting, and the tools whose result waits for a
# person in To approve (ADR 0056, D5). A new kind of proposal adds its tool here.
COMMENT_TOOLS = frozenset({"add_comment"})
PROPOSE_TOOLS = frozenset(
    {
        "propose_prompt_version",
        "create_skill",
        "update_skill_file",
        "submit_skill_version",
        "run_skill_test",
        "run_prompt_eval",
        "create_page",
        "update_draft",
        "submit_for_publication",
    }
)


class CatalogError(ValueError):
    """A folder of the catalog is not a valid agent: which one, and what to fix."""


@dataclass(frozen=True)
class BuiltinSkill:
    slug: str
    name: str
    description: str
    when_to_use: str
    files: tuple[dict[str, str], ...]


@dataclass(frozen=True)
class BuiltinTask:
    trigger: str
    action: str
    enabled: bool


@dataclass(frozen=True)
class BuiltinCase:
    name: str
    input: str
    expected: str


@dataclass(frozen=True)
class AgentDefinition:
    key: str  # the folder's name; it never changes, the handle may not either
    handle: str
    display_name: str
    department: str
    role: str
    color: str | None
    sprout: str | None
    mcp_tools: tuple[str, ...]
    prompt: str
    skills: tuple[BuiltinSkill, ...] = ()
    tasks: tuple[BuiltinTask, ...] = ()
    eval_cases: tuple[BuiltinCase, ...] = ()


def allowed_tools() -> frozenset[str]:
    """What a built-in agent may call: read, comment and propose, from every app's catalog."""
    extra = COMMENT_TOOLS | PROPOSE_TOOLS
    return frozenset(t.name for t in mcp_tools.catalog() if t.read_only or t.name in extra)


def not_allowed(tools: list[str] | tuple[str, ...] | None) -> list[str]:
    """The tools a built-in agent may not have; None (every tool) is never allowed."""
    if tools is None:
        return ["every tool"]
    allowed = allowed_tools()
    return sorted({t for t in tools if t not in allowed})


def _str(data: dict[str, Any], field: str, *, required: bool = True) -> str:
    value = data.get(field, "")
    if not isinstance(value, str) or (required and not value.strip()):
        raise CatalogError(f"'{field}' must be {'a non-empty' if required else 'a'} string")
    return value.strip()


def _optional(data: dict[str, Any], field: str) -> str | None:
    value = data.get(field)
    if value is not None and not isinstance(value, str):
        raise CatalogError(f"'{field}' must be a string or null")
    return value


def _list(data: dict[str, Any], field: str) -> list[dict[str, Any]]:
    value = data.get(field, [])
    if not isinstance(value, list) or not all(isinstance(v, dict) for v in value):
        raise CatalogError(f"'{field}' must be a list of objects")
    return value


def _files(folder: Path) -> tuple[dict[str, str], ...]:
    if not folder.is_dir():
        raise CatalogError(f"{folder.name} has no folder skills/{folder.name}/")
    files = [
        {"path": p.relative_to(folder).as_posix(), "content": p.read_text(encoding="utf-8")}
        for p in sorted(folder.rglob("*"))
        if p.is_file() and not any(part.startswith(".") for part in p.relative_to(folder).parts)
    ]
    return tuple(skills.check_files(list(files)))


def _skill(folder: Path, data: dict[str, Any]) -> BuiltinSkill:
    slug = _str(data, "slug")
    if not _KEY.match(slug) or len(slug) > 60:
        raise CatalogError(f"skill '{slug}': use lowercase letters, numbers and dashes")
    return BuiltinSkill(
        slug=slug,
        name=_str(data, "name")[:120],
        description=_str(data, "description", required=False)[:1000],
        when_to_use=_str(data, "when_to_use", required=False)[:1000],
        files=_files(folder / "skills" / slug),
    )


def _task(data: dict[str, Any]) -> BuiltinTask:
    trigger, action = _str(data, "trigger"), _str(data, "action")
    if len(trigger) > 200 or len(action) > 200:
        raise CatalogError("a task's trigger and action are at most 200 characters each")
    return BuiltinTask(trigger, action, data.get("enabled", True) is not False)


def _tools(data: dict[str, Any]) -> tuple[str, ...]:
    tools = data.get("mcp_tools")
    if not isinstance(tools, list) or not tools or not all(isinstance(t, str) for t in tools):
        raise CatalogError("'agent.mcp_tools' must list the MCP tools it may call")
    if wrong := not_allowed(tools):
        raise CatalogError(
            f"built-in agents only read, comment and propose (ADR 0056); remove {', '.join(wrong)}"
        )
    known = mcp_tools.known()
    return tuple(t for t in known if t in set(tools))


def _prompt(folder: Path) -> str:
    path = folder / "prompt" / "PROMPT.md"
    if not path.is_file():
        raise CatalogError("prompt/PROMPT.md is missing")
    body = _FRONTMATTER.sub("", path.read_text(encoding="utf-8"), count=1).strip()
    if not body or len(body) > prompts.MAX_BODY:
        raise CatalogError(f"prompt/PROMPT.md must have 1 to {prompts.MAX_BODY} characters")
    return body


def load_agent(folder: Path) -> AgentDefinition:
    """One folder of the catalog, checked the way the API checks the same fields."""
    try:
        try:
            data = json.loads((folder / "agent.json").read_text(encoding="utf-8"))
        except (OSError, json.JSONDecodeError) as exc:
            raise CatalogError(f"agent.json is missing or is not JSON ({exc})") from exc
        if not isinstance(data, dict) or not isinstance(data.get("agent"), dict):
            raise CatalogError("agent.json needs an 'agent' object")
        if (data.get("format"), data.get("format_version")) != (FORMAT, FORMAT_VERSION):
            raise CatalogError(f"agent.json must say format {FORMAT!r}, format_version 1")
        agent = data["agent"]
        handle = _str(agent, "handle")
        if normalize_handle(handle) != handle:
            raise CatalogError(f"handle '{handle}' must be lowercase, without @")
        tasks = tuple(_task(t) for t in _list(data, "tasks"))
        cases = tuple(
            BuiltinCase(_str(c, "name"), _str(c, "input"), _str(c, "expected", required=False))
            for c in _list(data, "eval_cases")
        )
        if len(tasks) > agents.MAX_TASKS or len(cases) > MAX_CASES:
            raise CatalogError(f"at most {agents.MAX_TASKS} tasks and {MAX_CASES} eval cases")
        return AgentDefinition(
            key=folder.name,
            handle=handle,
            display_name=normalize_display_name(_str(agent, "display_name")),
            department=agents.check_text(
                _str(agent, "department", required=False), "department", agents.DEPARTMENT_MAX
            ),
            role=agents.check_text(_str(agent, "role", required=False), "role", agents.ROLE_MAX),
            color=agents.check_color(_optional(agent, "color")),
            sprout=agents.check_sprout(_optional(agent, "sprout")),
            mcp_tools=_tools(agent),
            prompt=_prompt(folder),
            skills=tuple(_skill(folder, s) for s in _list(data, "skills")),
            tasks=tasks,
            eval_cases=cases,
        )
    except (CatalogError, ProblemError) as exc:
        reason = exc.detail if isinstance(exc, ProblemError) else str(exc)
        raise CatalogError(f"Built-in agent '{folder.name}': {reason}") from exc


def load_catalog(root: Path = CATALOG_DIR) -> list[AgentDefinition]:
    """Every agent of the catalog, by folder name. No folder means no built-in agents."""
    if not root.is_dir():
        return []
    folders = sorted(p for p in root.iterdir() if p.is_dir() and not p.name.startswith("."))
    for folder in folders:
        if not _KEY.match(folder.name):
            raise CatalogError(f"Built-in agent '{folder.name}': name the folder like rayo")
    catalog = [load_agent(folder) for folder in folders]
    handles = [d.handle for d in catalog]
    if dupes := sorted({h for h in handles if handles.count(h) > 1}):
        raise CatalogError(f"Two built-in agents share the handle {', '.join(dupes)}")
    return catalog


@dataclass(frozen=True)
class SyncReport:
    added: list[str]
    skipped: list[str]  # their handle already belongs to someone


def _note() -> str:
    return f"Comes with Radicle {__version__}"


async def _skill_for(db: AsyncSession, s: BuiltinSkill) -> Skill:
    """The instance's skill with this slug, or a new one, approved. Agents may share one."""
    skill = await db.scalar(select(Skill).where(Skill.slug == s.slug))
    if skill is not None:
        return skill
    skill = Skill(slug=s.slug, name=s.name, description=s.description, when_to_use=s.when_to_use)
    db.add(skill)
    await db.flush()
    db.add(
        SkillVersion(
            skill_id=skill.id,
            number=1,
            files=list(s.files),
            note=_note(),
            status=SkillStatus.approved,
            decided_at=utcnow(),
        )
    )
    return skill


async def _install(db: AsyncSession, d: AgentDefinition) -> None:
    """The agent, off, with its first prompt and skills approved: they ship reviewed (D6)."""
    user = User(
        handle=d.handle,
        display_name=d.display_name,
        kind=UserKind.agent,
        is_active=False,
        mcp_tools=list(d.mcp_tools),
    )
    db.add(user)
    await db.flush()
    db.add(
        AgentProfile(
            user_id=user.id,
            builtin=d.key,
            department=d.department,
            role=d.role,
            color=d.color,
            sprout=d.sprout,
        )
    )
    db.add(
        PromptVersion(
            agent_id=user.id,
            number=1,
            body=d.prompt,
            note=_note(),
            status=PromptStatus.approved,
            decided_at=utcnow(),
        )
    )
    for position, t in enumerate(d.tasks):
        db.add(
            AgentTask(
                agent_id=user.id,
                trigger=t.trigger,
                action=t.action,
                enabled=t.enabled,
                position=position,
            )
        )
    for c in d.eval_cases:
        db.add(PromptEvalCase(agent_id=user.id, name=c.name, input=c.input, expected=c.expected))
    for s in d.skills:
        skill = await _skill_for(db, s)
        db.add(SkillAssignment(skill_id=skill.id, agent_id=user.id))
    await db.flush()


async def sync(db: AsyncSession, catalog: list[AgentDefinition]) -> SyncReport:
    """Add the catalog's agents this instance lacks, turned off (ADR 0056, D3)."""
    await db.execute(text("SELECT pg_advisory_xact_lock(:k)"), {"k": _LOCK_KEY})
    have = set(
        await db.scalars(select(AgentProfile.builtin).where(AgentProfile.builtin.is_not(None)))
    )
    added: list[str] = []
    skipped: list[str] = []
    for d in catalog:
        if d.key in have:
            continue
        if await db.scalar(select(User.id).where(User.handle == d.handle)):
            log.warning("Built-in agent %s not added: @%s is someone else's", d.key, d.handle)
            skipped.append(d.key)
            continue
        await _install(db, d)
        added.append(d.key)
    return SyncReport(added, skipped)


async def sync_on_startup() -> None:
    """At every start. A failure never stops the app: it is logged and the next start retries."""
    try:
        catalog = load_catalog()
        async with get_sessionmaker()() as db:
            report = await sync(db, catalog)
            await db.commit()
    except Exception:
        log.exception("Could not add the agents that come with Radicle; the next start retries")
        return
    if report.added:
        log.info("Added the agents that come with Radicle, off: %s", ", ".join(report.added))
