"""Import a .radicle file (ADR 0054, D5). What it brings waits in To approve: nobody approves
anything here. Importing the same file twice changes nothing the second time."""

from dataclasses import dataclass, field
from typing import Any, Literal

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from radicle.docket.db.models import PromptStatus, Skill, SkillStatus, User, UserKind
from radicle.docket.services import bundle_format, prompts, skills
from radicle.docket.services.bundle_format import Bundle
from radicle.platform.errors import NotFound, ValidationFailed

Action = Literal["create", "update", "unchanged"]
_KEPT = (SkillStatus.in_review, SkillStatus.approved)


@dataclass
class Item:
    kind: str  # agent, prompt or skill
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
        raise _invalid("This Radicle imports skills and prompts; agents come next.")
    if plan.kind == "prompt":
        target = await _target(db, agent or str(_one(bundle, "prompt")["ref"]))
        plan.items.append(await _prompt(db, by, bundle, target, dry=dry))
    else:
        plan.items.append(await _skill(db, by, bundle, _one(bundle, "skill"), dry=dry))
    return plan


async def preview(db: AsyncSession, by: User, data: bytes, *, agent: str | None = None) -> Plan:
    """What the file brings and what it would create, update or leave as it is. Writes nothing."""
    return await _import(db, by, data, agent, dry=True)


async def run(db: AsyncSession, by: User, data: bytes, *, agent: str | None = None) -> Plan:
    """Import it: each version waits in To approve. `agent` sends a prompt to another agent."""
    return await _import(db, by, data, agent, dry=False)
