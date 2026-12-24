"""An agent as an ICM folder (ADR 0052): the files its client opens to work as that agent.

Radicle keeps the structure; Claude, Codex or any MCP client does the work. Export only, and
never a secret: no tokens, no keys. The .radicle file (ADR 0054) carries it to another instance.
"""

import io
import json
import zipfile
from dataclasses import dataclass
from datetime import datetime
from typing import Any

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from radicle import __version__
from radicle.docket.db.models import (
    PromptVersion,
    Skill,
    SkillAssignment,
    SkillStatus,
    SkillVersion,
    utcnow,
)
from radicle.docket.services import agents, prompt_evals, prompts
from radicle.docket.services.agents import AgentView, sprout_of

FORMAT_VERSION = 1


@dataclass(frozen=True)
class FolderFile:
    path: str
    content: str


@dataclass(frozen=True)
class AgentFolder:
    root: str  # the folder's name: the agent's handle
    files: list[FolderFile]


def _iso(value: datetime | None) -> str | None:
    return value.isoformat() if value else None


def _frontmatter(fields: dict[str, Any]) -> str:
    lines = [f"{k}: {json.dumps(v, ensure_ascii=False)}" for k, v in fields.items()]
    return "---\n" + "\n".join(lines) + "\n---\n\n"


def _cell(text: str) -> str:
    return text.replace("\n", " ").replace("|", "\\|")


def prompt_file(v: PromptVersion) -> str:
    """A prompt version as Markdown, with its data as frontmatter."""
    meta = {
        "version": v.number,
        "status": v.status.value,
        "note": v.note,
        "proposed_by": v.proposed_by.handle if v.proposed_by else None,
        "decided_by": v.decided_by.handle if v.decided_by else None,
        "created_at": _iso(v.created_at),
        "decided_at": _iso(v.decided_at),
    }
    return _frontmatter(meta) + v.body.rstrip() + "\n"


async def _skills(db: AsyncSession, agent: AgentView) -> list[tuple[Skill, SkillVersion | None]]:
    """The allowed skills assigned to the agent, each with its newest approved version (or none)."""
    assigned = list(
        await db.scalars(
            select(Skill)
            .join(SkillAssignment, SkillAssignment.skill_id == Skill.id)
            .where(SkillAssignment.agent_id == agent.user.id, Skill.allowed)
            .order_by(Skill.slug)
        )
    )
    approved: dict[Any, SkillVersion] = {}
    for v in await db.scalars(
        select(SkillVersion)
        .where(
            SkillVersion.skill_id.in_([s.id for s in assigned]),
            SkillVersion.status == SkillStatus.approved,
        )
        .order_by(SkillVersion.number)
    ):
        approved[v.skill_id] = v  # ascending, so the newest approved wins
    return [(s, approved.get(s.id)) for s in assigned]


def _agents_md(agent: AgentView, in_use: PromptVersion | None, n_skills: int) -> str:
    user, profile = agent.user, agent.profile
    parts = (profile.role, profile.department) if profile else ()
    what = " · ".join(x for x in parts if x)
    prompt = f"v{in_use.number}" if in_use else "none approved yet"
    return f"""# @{user.handle}: {user.display_name}

{what or "An agent of this Radicle instance."}

You are this agent. Radicle keeps your structure and never runs you: you do the work with your
own model and reach Radicle over MCP (ADR 0052).

| For | Read |
|---|---|
| What you do, what you read and who checks it | `CONTEXT.md` |
| Your instructions ({prompt}) | `prompt/PROMPT.md` |
| Earlier versions of your prompt | `prompt/versions/` |
| Your skills ({n_skills}) | `skills/<slug>/SKILL.md` |
| What you may do in Radicle | `permissions.md` |
| Your standing tasks | `tasks.md` |
| Your eval set | `evals/cases.md` |
| The same data, for import | `agent.json` |
"""


def _context_md(agent: AgentView, skills: list[tuple[Skill, SkillVersion | None]]) -> str:
    handle = agent.user.handle
    listed = [
        f"- `skills/{s.slug}/`: {s.name}, v{v.number}." if v else f"- {s.name}: none approved yet."
        for s, v in skills
    ] or ["- None assigned yet."]
    return f"""# @{handle}: how it works

## Reads

- `prompt/PROMPT.md`: the prompt in use. A person approved it.
- Each skill, at its newest approved version:
{chr(10).join(listed)}
- Radicle over MCP, within `permissions.md`: start with `whoami` and `my_tickets`.

## Does

- The tickets assigned to @{handle}, and the standing tasks in `tasks.md` when their trigger
  happens.

## Writes

- Only through Radicle's MCP tools: ticket changes and comments, proposed prompt versions
  (`propose_prompt_version`) and skill drafts (`update_skill_file`).

## Check

- A person approves every prompt and skill version in To approve. An agent never approves its
  own work.
- `evals/cases.md` is the eval set: run it against a version with `run_prompt_eval`.
"""


def _permissions_md(agent: AgentView) -> str:
    tools = agent.user.mcp_tools
    listed = "\n".join(f"- `{t}`" for t in tools) if tools else "- None."
    allowed = "Every MCP tool." if tools is None else f"Only these MCP tools:\n\n{listed}"
    state = "active" if agent.user.is_active else "deactivated: its tokens no longer work"
    return f"# @{agent.user.handle}: permissions\n\n- The agent is {state}.\n- {allowed}\n"


async def export_folder(db: AsyncSession, handle: str) -> AgentFolder:
    """Every file of the agent's folder, in a stable order."""
    agent = await agents.get_agent(db, handle)
    user, profile = agent.user, agent.profile
    versions = await prompts.list_versions(db, user)
    in_use = prompts.in_use(versions)
    skills = await _skills(db, agent)
    tasks = await agents.list_tasks(db, user)
    cases = await prompt_evals.list_cases(db, user)

    files = [
        FolderFile("AGENTS.md", _agents_md(agent, in_use, len(skills))),
        FolderFile("CLAUDE.md", "Read `AGENTS.md`: it says who you are and where everything is.\n"),
        FolderFile("CONTEXT.md", _context_md(agent, skills)),
        FolderFile(
            "prompt/PROMPT.md",
            prompt_file(in_use)
            if in_use
            else "# No approved prompt yet\n\nPropose one with `propose_prompt_version`.\n",
        ),
    ]
    for pv in reversed(versions):  # oldest first
        files.append(FolderFile(f"prompt/versions/v{pv.number:02d}.md", prompt_file(pv)))
    for s, v in skills:
        for f in sorted(v.files if v else [], key=lambda f: str(f["path"])):
            files.append(FolderFile(f"skills/{s.slug}/{f['path']}", str(f["content"])))
    files.append(FolderFile("permissions.md", _permissions_md(agent)))
    task_rows = "\n".join(
        f"| {_cell(t.trigger)} | {_cell(t.action)} | {'on' if t.enabled else 'off'} |"
        for t in tasks
    )
    table = f"| When | What | State |\n|---|---|---|\n{task_rows}\n" if tasks else "None yet.\n"
    files.append(FolderFile("tasks.md", f"# @{user.handle}: standing tasks\n\n{table}"))
    case_blocks = [
        f"## {c.name}\n\nInput:\n\n{c.input.rstrip()}\n\n"
        f"A good answer:\n\n{c.expected.rstrip() or '(not written)'}\n"
        for c in cases
    ]
    evals = "\n".join(case_blocks) if cases else "No cases yet.\n"
    files.append(FolderFile("evals/cases.md", f"# @{user.handle}: eval set\n\n{evals}"))
    manifest = {
        "format": "radicle-agent",
        "format_version": FORMAT_VERSION,
        "radicle_version": __version__,
        "exported_at": utcnow().isoformat(),
        "agent": {
            "handle": user.handle,
            "display_name": user.display_name,
            "is_active": user.is_active,
            "department": profile.department if profile else "",
            "role": profile.role if profile else "",
            "color": profile.color if profile else None,
            "sprout": sprout_of(profile),
            "mcp_tools": user.mcp_tools,
        },
        "prompt": {
            "in_use": in_use.number if in_use else None,
            "versions": [
                {"number": v.number, "status": v.status.value, "note": v.note}
                for v in reversed(versions)
            ],
        },
        "skills": [
            {
                "slug": s.slug,
                "name": s.name,
                "description": s.description,
                "when_to_use": s.when_to_use,
                "version": v.number if v else None,
            }
            for s, v in skills
        ],
        "tasks": [{"trigger": t.trigger, "action": t.action, "enabled": t.enabled} for t in tasks],
        "eval_cases": [{"name": c.name, "input": c.input, "expected": c.expected} for c in cases],
    }
    manifest_json = json.dumps(manifest, ensure_ascii=False, indent=2) + "\n"
    files.append(FolderFile("agent.json", manifest_json))
    return AgentFolder(user.handle, files)


def to_zip(folder: AgentFolder) -> bytes:
    """The folder as a zip whose entries sit under `<root>/`."""
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED) as zf:
        for f in folder.files:
            zf.writestr(f"{folder.root}/{f.path}", f.content)
    return buf.getvalue()
