"""Packages of skills: see them, install, update and remove one, and turn a skill on or off."""

from typing import Annotated, Any

from mcp.server.mcpserver import Context, MCPServer
from pydantic import Field

from radicle.docket.mcp.tools.skills import Slug
from radicle.platform.mcp.api import api

PackId = Annotated[str, Field(description="Package id from list_skill_packs, e.g. superpowers")]


def _summary(p: dict[str, Any]) -> dict[str, Any]:
    here = p["installed"]
    return {
        "id": p["id"],
        "repo": p["repo"],
        "license": p["license"],
        "reviewer": p["reviewer"],
        "about": p["about"]["en"],
        "skills": len(p["skills"]),
        "installed": {"commit": here["commit"][:7], "waiting": here["waiting"]} if here else None,
        **({"link": _link(p["link"])} if p["link"] else {}),
    }


def _link(link: dict[str, Any]) -> dict[str, Any]:
    return {k: link[k] for k in ("url", "state", "done", "total", "error", "doubts")}


def register(server: MCPServer) -> None:
    @server.tool()
    async def list_skill_packs(
        ctx: Context,
        pack: Annotated[str | None, Field(description="Only this one, with its skills")] = None,
    ) -> list[dict[str, Any]]:
        """The packages of skills Radicle offers from GitHub and which ones are installed. With
        `pack`, also each skill: what it is for and what the security review said."""
        async with api(ctx) as client:
            if pack is None:
                return [_summary(p) for p in await client.call("GET", "/skill-packs")]
            p = await client.call("GET", f"/skill-packs/{pack}")
        here = {s["pack_slug"]: s for s in p["here"]}
        names = [
            {
                "skill": s["slug"],
                "description": s["description"],
                "kind": s["kind"],
                "risk": s["risk"],
                "found": s["found"],
                **(
                    {"slug": mine["slug"], "allowed": mine["allowed"], "agents": mine["agents"]}
                    if (mine := here.get(s["slug"]))
                    else {}
                ),
            }
            for s in p["skills"]
        ]
        return [{**_summary(p), "commit": p["commit"], "needs": p["needs"], "skills": names}]

    @server.tool()
    async def add_skill_pack(
        ctx: Context,
        url: Annotated[
            str,
            Field(
                description="GitHub link to a public repository or a folder of it", max_length=500
            ),
        ],
    ) -> dict[str, Any]:
        """Read the skills of a public repository on GitHub from its link: what each one does, the
        license and a security review if SkillSpector is on Radicle's computer. Installs nothing.
        It takes some seconds per skill: call list_skill_packs with its id until link.state is
        ready, and tell the person what link.doubts says before installing. Instance admins only."""
        async with api(ctx) as client:
            return _summary(await client.call("POST", "/skill-packs", json={"url": url}))

    @server.tool()
    async def install_skill_pack(
        ctx: Context,
        pack: PackId,
        skills: Annotated[list[str] | None, Field(description="Only these skills")] = None,
        accept: Annotated[
            bool,
            Field(description="Only after a person saw its link.doubts and said yes"),
        ] = False,
    ) -> dict[str, Any]:
        """Download a package from GitHub at its reviewed commit, or the skills of it that were
        left out. Instance admins only. Installed by an agent, its skills wait in To approve. Then
        give them to agents with assign_skill."""
        async with api(ctx) as client:
            p = await client.call(
                "POST", f"/skill-packs/{pack}/install", json={"skills": skills, "accept": accept}
            )
        return {
            **_summary(p),
            "skills": [s["slug"] for s in p["here"] if s["allowed"]],
            "turned_off": [s["slug"] for s in p["here"] if not s["allowed"]],
        }

    @server.tool()
    async def update_skill_pack(
        ctx: Context,
        pack: PackId,
        commit: Annotated[str | None, Field(description="The commit of the first call")] = None,
    ) -> dict[str, Any]:
        """Without commit: what the package's repository has now that this one doesn't, writing
        nothing. Call again with that commit to send the changes to To approve. Instance admins
        only."""
        async with api(ctx) as client:
            if commit is None:
                found = await client.call("GET", f"/skill-packs/{pack}/changes")
            else:
                found = await client.call(
                    "POST", f"/skill-packs/{pack}/update", json={"commit": commit}
                )
        return {**found, "sent_to_approve": commit is not None}

    @server.tool()
    async def uninstall_skill_pack(ctx: Context, pack: PackId) -> dict[str, Any]:
        """Remove a package with its skills, their versions and who loads them. It can't be
        undone, so ask the person first. One added with a link stays on the list: call it again
        to take it off. Instance admins only."""
        async with api(ctx) as client:
            p = await client.call("GET", f"/skill-packs/{pack}")
            if p["link"] and not p["installed"]:
                await client.call("DELETE", f"/skill-packs/{pack}/link")
                return {"removed": [], "off_the_list": True}
            gone = await client.call("DELETE", f"/skill-packs/{pack}")
        return {"removed": gone["skills"]}

    @server.tool()
    async def allow_skill(ctx: Context, slug: Slug, allowed: bool = True) -> dict[str, Any]:
        """Turn a skill on or off for every agent, without changing who has it assigned.
        Instance admins only."""
        async with api(ctx) as client:
            s = await client.call("PUT", f"/skills/{slug}/allowed", json={"allowed": allowed})
        return {"slug": s["slug"], "allowed": s["allowed"], "agents": s["agents"]}
