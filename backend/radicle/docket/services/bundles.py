"""Share an agent, a skill, a prompt, a view or a tour with another Radicle as a .radicle file (ADR
0054).

Each export reads only agents, prompts and skills: never a token, an email or a ticket.
"""

import json
import re
import unicodedata
import uuid
from dataclasses import dataclass
from typing import Any

from sqlalchemy.ext.asyncio import AsyncSession

from radicle.docket.db.models import User
from radicle.docket.services import (
    agent_folder,
    agents,
    bundle_format,
    custom_tours,
    custom_views,
    prompts,
    skills,
)
from radicle.platform.errors import NotFound


@dataclass(frozen=True)
class Export:
    filename: str
    data: bytes


async def export_skill(db: AsyncSession, slug: str, number: int | None = None) -> Export:
    """The newest approved version (or the newest one), unless `number` picks another."""
    view = await skills.get_skill(db, slug)
    version = skills.get_version(view, number) if number else view.approved or view.latest
    if version is None:  # pragma: no cover - a skill is born with v1
        raise NotFound(f"Skill '{slug}' has no versions to share.", code="skill_version_not_found")
    skill = view.skill
    files = [
        (f"skills/{skill.slug}/{f['path']}", str(f["content"]))
        for f in sorted(version.files, key=lambda f: str(f["path"]))
    ]
    entry = {
        "kind": "skill",
        "ref": skill.slug,
        "name": skill.name,
        "version": version.number,
        "status": version.status.value,
        "description": skill.description,
        "when_to_use": skill.when_to_use,
    }
    meta = bundle_format.manifest("skill", skill.name, version.number, [entry])
    return Export(f"{skill.slug}.radicle", bundle_format.pack(meta, files))


async def export_prompt(db: AsyncSession, handle: str, number: int | None = None) -> Export:
    """The version in use (or the newest one), unless `number` picks another."""
    agent = await agents.get_agent(db, handle)
    user = agent.user
    if number:
        version = await prompts.get_version(db, user, number)
    else:
        versions = await prompts.list_versions(db, user)
        found = prompts.in_use(versions) or next(iter(versions), None)
        if found is None:
            raise NotFound(
                f"@{user.handle} has no prompt yet. Propose one, then share it.",
                code="prompt_version_not_found",
            )
        version = found
    entry = {
        "kind": "prompt",
        "ref": user.handle,
        "name": user.display_name,
        "version": version.number,
        "status": version.status.value,
    }
    meta = bundle_format.manifest("prompt", user.display_name, version.number, [entry])
    files = [("prompt/PROMPT.md", agent_folder.prompt_file(version))]
    return Export(
        f"{user.handle}-prompt-v{version.number}.radicle", bundle_format.pack(meta, files)
    )


async def export_agent(db: AsyncSession, handle: str) -> Export:
    """The agent's folder (ADR 0052) as it is, with what agent.json says in the manifest."""
    folder = await agent_folder.export_folder(db, handle)
    files = [(f.path, f.content) for f in folder.files]
    data = json.loads(next(content for path, content in files if path == "agent.json"))
    agent, in_use = data["agent"], data["prompt"]["in_use"]
    name, ref = agent["display_name"], agent["handle"]
    contents: list[dict[str, Any]] = [
        {"kind": "agent", "ref": ref, "name": name, "version": in_use}
    ]
    if in_use:
        contents.append(
            {"kind": "prompt", "ref": ref, "name": name, "version": in_use, "status": "approved"}
        )
    keys = ("name", "version", "description", "when_to_use")
    contents += [  # a skill nobody approved has no files in the folder
        {"kind": "skill", "ref": s["slug"], "status": "approved", **{k: s[k] for k in keys}}
        for s in data["skills"]
        if s["version"] is not None
    ]
    meta = bundle_format.manifest("agent", name, in_use, contents)
    return Export(f"{folder.root}.radicle", bundle_format.pack(meta, files))


def _slug(title: str, default: str = "view") -> str:
    plain = unicodedata.normalize("NFKD", title).encode("ascii", "ignore").decode().lower()
    return re.sub(r"[^a-z0-9]+", "-", plain).strip("-")[:60] or default


async def export_view(db: AsyncSession, user: User, view_id: uuid.UUID) -> Export:
    """A saved view someone can open (RAD-178): its blocks and what each one asks for. No
    numbers, no tickets, and not who it is shared with."""
    view = await custom_views.get(db, user, view_id)
    slug = _slug(view.title)
    data = {k: getattr(view, k) for k in ("title", "description", "range", "query", "blocks")}
    entry = {"kind": "view", "ref": slug, "name": view.title, "description": view.description}
    meta = bundle_format.manifest("view", view.title, None, [entry])
    text = json.dumps(data, ensure_ascii=False, indent=2) + "\n"
    return Export(f"{slug}.radicle", bundle_format.pack(meta, [("view/view.json", text)]))


async def export_tour(db: AsyncSession, user: User, tour_id: uuid.UUID) -> Export:
    """A tour someone can see (RAD-211): its steps, without whose it is."""
    tour = await custom_tours.get(db, user, tour_id)
    slug = _slug(tour.title, "tour")
    data = {k: getattr(tour, k) for k in ("title", "description", "steps")}
    entry = {"kind": "tour", "ref": slug, "name": tour.title, "description": tour.description}
    meta = bundle_format.manifest("tour", tour.title, None, [entry])
    text = json.dumps(data, ensure_ascii=False, indent=2) + "\n"
    return Export(f"{slug}.radicle", bundle_format.pack(meta, [("tour/tour.json", text)]))
