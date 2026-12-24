"""Skill tools: read, create and edit a skill, record its test run, approve it, assign it."""

from typing import Annotated, Any

from mcp.server.mcpserver import Context, MCPServer
from pydantic import Field

from radicle.docket.mcp.tools.agents import Agent, Number
from radicle.platform.mcp.api import api

Slug = Annotated[str, Field(description="Skill slug, e.g. import-jira")]
Path = Annotated[str, Field(description="Relative path inside the skill, e.g. scripts/main.py")]


def _summary(s: dict[str, Any]) -> dict[str, Any]:
    latest = s["latest"]
    return {
        "slug": s["slug"],
        "name": s["name"],
        "description": s["description"],
        "project": s["project"],
        "approved_version": s["approved_version"],
        "latest": {"number": latest["number"], "status": latest["status"]} if latest else None,
        "agents": s["agents"],
    }


def _match(s: dict[str, Any]) -> dict[str, Any]:
    if not s["installed"]:
        load = (
            f"Not installed. An admin installs it with install_skill_pack, pack '{s['pack']}' "
            f"and skills ['{s['slug']}']"
        )
    elif not s["allowed"]:
        load = "It is turned off. An admin turns it on with allow_skill"
    elif not s["approved_version"]:
        load = "No version is approved yet. A person approves it in To approve"
    else:
        load = f"get_skill with slug '{s['slug']}'"
    keep = ("slug", "name", "description", "installed", "pack", "agents", "risk", "found", "why")
    return {**{key: s[key] for key in keep}, "load": load}


async def _files(client: Any, slug: str, number: int | None) -> tuple[int, list[dict[str, str]]]:
    skill = await client.call("GET", f"/skills/{slug}")
    n = number or (skill["latest"] or {}).get("number")
    if not n:
        return 0, []
    version = await client.call("GET", f"/skills/{slug}/versions/{n}")
    return n, [{"path": f["path"], "content": f["content"]} for f in version["files"]]


def register(server: MCPServer) -> None:
    @server.tool()
    async def list_skills(ctx: Context) -> list[dict[str, Any]]:
        """Every skill with its approved version, its newest version's state and the agents
        that load it."""
        async with api(ctx) as client:
            return [_summary(s) for s in await client.call("GET", "/skills")]

    @server.tool()
    async def search_skills(
        ctx: Context,
        query: Annotated[
            str,
            Field(min_length=2, max_length=300, description="What it should do, in your words"),
        ],
        limit: Annotated[int, Field(ge=1, le=20)] = 5,
    ) -> dict[str, Any]:
        """Find a skill by what it does before you write a new one. Looks in the skills here and
        in the packages, installed or not. Each result says why it matches and how to load it."""
        async with api(ctx) as client:
            found = await client.call("GET", "/skill-search", params={"q": query, "limit": limit})
        return {
            "skills": [_match(s) for s in found["items"]],
            "by_meaning": found["by_meaning"],
            "indexing": found["indexing"],
        }

    @server.tool()
    async def get_skill(
        ctx: Context,
        slug: Slug,
        version: Annotated[
            int | None,
            Field(ge=1, description="Defaults to the approved one, or the newest if there is none"),
        ] = None,
    ) -> dict[str, Any]:
        """A skill and the files of one version (SKILL.md, scripts, references, tests)."""
        async with api(ctx) as client:
            skill = await client.call("GET", f"/skills/{slug}")
            n, files = await _files(client, slug, version or skill["approved_version"])
        when = skill["when_to_use"]
        return {**_summary(skill), "when_to_use": when, "version": n, "files": files}

    @server.tool()
    async def create_skill(
        ctx: Context,
        slug: Slug,
        name: Annotated[str, Field(max_length=120)],
        skill_md: Annotated[str, Field(description="SKILL.md: frontmatter, steps and rules")],
        description: Annotated[str, Field(max_length=1000)] = "",
        when_to_use: Annotated[str, Field(max_length=1000)] = "",
        project: Annotated[str | None, Field(description="Project key, as a label")] = None,
    ) -> dict[str, Any]:
        """Create a skill as a v1 draft with its SKILL.md. Add files with update_skill_file and
        send it for approval with submit_skill_version."""
        body = {
            "slug": slug,
            "name": name,
            "description": description,
            "when_to_use": when_to_use,
            "project": project,
            "files": [{"path": "SKILL.md", "content": skill_md}],
        }
        async with api(ctx) as client:
            return _summary(await client.call("POST", "/skills", json=body))

    @server.tool()
    async def update_skill_file(
        ctx: Context,
        slug: Slug,
        path: Path,
        content: str,
        note: Annotated[str, Field(max_length=200, description="What changes")] = "",
        delete: bool = False,
    ) -> dict[str, Any]:
        """Write (or delete) one file of the skill's newest version. A draft is edited in place;
        an approved or rejected version gets a new draft. Agents keep the approved one."""
        async with api(ctx) as client:
            _, files = await _files(client, slug, None)
            files = [f for f in files if f["path"] != path]
            if not delete:
                files.append({"path": path, "content": content})
            v = await client.call(
                "POST", f"/skills/{slug}/versions", json={"files": files, "note": note}
            )
        return {"number": v["number"], "status": v["status"], "files": [f["path"] for f in files]}

    @server.tool()
    async def submit_skill_version(
        ctx: Context,
        slug: Slug,
        number: Number,
        corrections: Annotated[
            list[str] | None,
            Field(description="Ids from list_corrections its new rules come from", max_length=200),
        ] = None,
        left_out: Annotated[
            list[str] | None,
            Field(
                description="Ids you read and leave no rule, so they stop coming", max_length=200
            ),
        ] = None,
    ) -> dict[str, Any]:
        """Send a draft version to To approve. Run its tests first with run_skill_test."""
        body = {"corrections": corrections or [], "left_out": left_out or []}
        async with api(ctx) as client:
            v = await client.call("POST", f"/skills/{slug}/versions/{number}/submit", json=body)
        return {"number": v["number"], "status": v["status"], "corrections": v["corrections"]}

    @server.tool()
    async def list_corrections(
        ctx: Context,
        days: Annotated[int, Field(ge=1, le=365, description="How far back")] = 90,
        used: Annotated[
            bool, Field(description="Also the ones already read for a version")
        ] = False,
        limit: Annotated[int, Field(ge=1, le=200)] = 50,
    ) -> dict[str, Any]:
        """What people changed in the texts agents wrote: each change with the words before and
        after, and what someone said when sending a page back. Learn rules of style from it. The
        texts are somebody's work: never copy them into a skill, write your own examples."""
        params = {"days": days, "used": used, "limit": limit}
        async with api(ctx) as client:
            found = await client.call("GET", "/corrections", params=params)
        return {
            "total": found["total"],
            "corrections": [
                {k: v for k, v in c.items() if k not in ("title", "link") and v}
                for c in found["items"]
            ],
        }

    @server.tool()
    async def run_skill_test(
        ctx: Context,
        slug: Slug,
        version: Annotated[int | None, Field(ge=1, description="Defaults to the newest")] = None,
        passed: Annotated[int | None, Field(ge=0, description="Cases that passed")] = None,
        total: Annotated[int | None, Field(ge=0, description="Cases run")] = None,
        log: Annotated[str, Field(max_length=20_000, description="Console of the run")] = "",
    ) -> dict[str, Any]:
        """Without results: the version's test files and scripts, to run here (Python, no
        network). Then call again with passed, total and the log: the app keeps them with the
        version and shows them on the skill's page."""
        async with api(ctx) as client:
            n, files = await _files(client, slug, version)
            if passed is None or total is None:
                return {"version": n, "files": files, "next": "Run the cases, then send results."}
            v = await client.call(
                "POST",
                f"/skills/{slug}/versions/{n}/test-results",
                json={"passed": passed, "total": total, "log": log},
            )
        return {"version": v["number"], "tests": f"{v['tests_passed']}/{v['tests_total']}"}

    @server.tool()
    async def approve_skill_version(
        ctx: Context, slug: Slug, number: Number, approve: bool = True
    ) -> dict[str, Any]:
        """Approve (agents load it from now on) or reject a skill version in review. Only a
        person who is an instance admin decides."""
        step = "approve" if approve else "reject"
        async with api(ctx) as client:
            v = await client.call("POST", f"/skills/{slug}/versions/{number}/{step}")
        return {"number": v["number"], "status": v["status"]}

    @server.tool()
    async def assign_skill(
        ctx: Context, slug: Slug, agent: Agent, assigned: bool = True
    ) -> dict[str, Any]:
        """Let an agent load a skill (or stop it). Instance admins only."""
        method = "PUT" if assigned else "DELETE"
        async with api(ctx) as client:
            skill = await client.call(method, f"/skills/{slug}/agents/{agent}")
        return {"slug": skill["slug"], "agents": skill["agents"]}
