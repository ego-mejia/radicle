"""Packages of skills (RAD-194, ADR 0066), against a GitHub with one repository."""

from typing import Any

import pytest
from httpx import AsyncClient

from tests.conftest import Actor, bearer_for_new_human, new_agent
from tests.fake_github import FIRST, SECOND, FakeGitHub, skill
from tests.mcp.conftest import McpFor, error_text, payload
from tests.mcp.conftest import mcp_for as mcp_for

URL = "/api/v1/skill-packs"


@pytest.fixture
def github(monkeypatch: pytest.MonkeyPatch) -> FakeGitHub:
    return FakeGitHub().install(monkeypatch)


async def install(client: AsyncClient, admin: Actor, **body: Any) -> dict[str, Any]:
    r = await client.post(f"{URL}/tools/install", headers=admin.headers, json=body)
    assert r.status_code == 201, r.text
    found: dict[str, Any] = r.json()
    return found


async def moved(github: FakeGitHub, **files: str) -> None:
    """The repository moves on: a new commit with these files over the first one."""
    kept = {p: c for p, c in github.commits[FIRST].items() if p != "skills/scan/SKILL.md"}
    github.commits[SECOND] = {**kept, **files}
    github.head = SECOND


async def test_lists_packages_without_asking_github(
    client: AsyncClient, admin: Actor, github: FakeGitHub
) -> None:
    mona = await bearer_for_new_human(client, admin, "monica")
    r = await client.get(URL, headers=mona.headers)
    (pack,) = r.json()
    assert pack["installed"] is None and pack["license"] == "MIT"
    assert [(s["slug"], s["risk"], s["files"]) for s in pack["skills"]] == [
        ("scan", "high", 1),
        ("tdd", "low", 2),
    ]
    assert github.asked == []
    r = await client.get(f"{URL}/nope", headers=mona.headers)
    assert r.status_code == 404 and r.json()["type"].endswith("/skill_pack_not_found")


async def test_installs_approved_and_turns_off_what_came_out_high(
    client: AsyncClient, admin: Actor, github: FakeGitHub
) -> None:
    pack = await install(client, admin)
    assert pack["installed"]["skills"] == 2 and pack["installed"]["waiting"] == 0
    here = {s["pack_slug"]: s for s in pack["here"]}
    assert here["tdd"]["allowed"] and not here["scan"]["allowed"]
    assert here["tdd"]["approved_version"] == 1 and here["tdd"]["kind"] == "code"
    assert here["tdd"]["description"] == "Says how: tdd."
    # Only its files, at the reviewed commit.
    assert len(github.asked) == 3 and all(FIRST in url for url in github.asked)
    v = await client.get("/api/v1/skills/tdd/versions/1", headers=admin.headers)
    assert [f["path"] for f in v.json()["files"]] == ["SKILL.md", "references/red.md"]
    r = await client.post(f"{URL}/tools/install", headers=admin.headers, json={})
    assert r.status_code == 409 and r.json()["type"].endswith("/skill_pack_installed")


async def test_adds_the_skills_that_were_left_out(
    client: AsyncClient, admin: Actor, github: FakeGitHub
) -> None:
    pack = await install(client, admin, skills=["tdd"])
    assert [s["pack_slug"] for s in pack["here"]] == ["tdd"]
    github.asked.clear()
    pack = await install(client, admin)
    assert sorted(s["pack_slug"] for s in pack["here"]) == ["scan", "tdd"]
    assert len(github.asked) == 1  # only what wasn't here


async def test_agents_load_only_what_is_allowed(
    client: AsyncClient, admin: Actor, github: FakeGitHub
) -> None:
    await install(client, admin)
    await new_agent(client, admin, "bolt")
    for slug in ("tdd", "scan"):
        await client.put(f"/api/v1/skills/{slug}/agents/bolt", headers=admin.headers)

    async def loaded() -> set[str]:
        r = await client.get("/api/v1/agents/bolt/folder", headers=admin.headers)
        return {f["path"].split("/")[1] for f in r.json()["files"] if f["path"][:7] == "skills/"}

    assert await loaded() == {"tdd"}
    r = await client.put(
        "/api/v1/skills/scan/allowed", headers=admin.headers, json={"allowed": True}
    )
    assert r.json()["allowed"] and r.json()["agents"] == ["bolt"]
    await client.put("/api/v1/skills/tdd/allowed", headers=admin.headers, json={"allowed": False})
    assert await loaded() == {"scan"}


async def test_keeps_the_name_of_a_skill_that_was_here(
    client: AsyncClient, admin: Actor, github: FakeGitHub
) -> None:
    files = [{"path": "SKILL.md", "content": "# Mine"}]
    body = {"slug": "tdd", "name": "My TDD", "files": files}
    await client.post("/api/v1/skills", headers=admin.headers, json=body)
    pack = await install(client, admin, skills=["tdd"])
    assert [(s["slug"], s["pack_slug"]) for s in pack["here"]] == [("tools-tdd", "tdd")]
    r = await client.delete(f"{URL}/tools", headers=admin.headers)
    assert r.json() == {"skills": ["tools-tdd"]}
    r = await client.get("/api/v1/skills", headers=admin.headers)
    assert [s["slug"] for s in r.json()] == ["tdd"]


async def test_says_what_can_not_be_installed(
    client: AsyncClient, admin: Actor, github: FakeGitHub
) -> None:
    async def tried(**body: Any) -> tuple[int, str]:
        r = await client.post(f"{URL}/tools/install", headers=admin.headers, json=body)
        return r.status_code, r.json()["type"].rsplit("/", 1)[1]

    assert await tried(skills=["nope"]) == (422, "invalid_skill")
    assert await tried(skills=[]) == (422, "invalid_skill")
    github.down = True
    assert await tried() == (503, "github_unavailable")
    # Nothing was left half installed.
    r = await client.get(f"{URL}/tools", headers=admin.headers)
    assert r.json()["installed"] is None and r.json()["here"] == []
    for r in (
        await client.delete(f"{URL}/tools", headers=admin.headers),
        await client.get(f"{URL}/tools/changes", headers=admin.headers),
    ):
        assert r.status_code == 409 and r.json()["type"].endswith("/skill_pack_not_installed")


async def test_an_update_waits_in_to_approve(
    client: AsyncClient, admin: Actor, github: FakeGitHub
) -> None:
    await install(client, admin)
    r = await client.get(f"{URL}/tools/changes", headers=admin.headers)
    assert r.json() == {"commit": FIRST, "since": FIRST, "skills": []}

    better = {"skills/tdd/SKILL.md": skill("tdd", "Red, then green.")}
    await moved(github, **better, **{"skills/ship/SKILL.md": skill("ship")})
    found = (await client.get(f"{URL}/tools/changes", headers=admin.headers)).json()
    assert found["commit"] == SECOND and found["since"] == FIRST
    assert {c["slug"]: (c["action"], c["files"]) for c in found["skills"]} == {
        "ship": ("new", ["SKILL.md"]),
        "tdd": ("changed", ["SKILL.md"]),
        "scan": ("gone", []),
    }
    r = await client.post(f"{URL}/tools/update", headers=admin.headers, json={"commit": SECOND})
    assert r.status_code == 200, r.text
    pack = (await client.get(f"{URL}/tools", headers=admin.headers)).json()
    assert pack["installed"]["commit"] == SECOND and pack["installed"]["waiting"] == 2
    here = {s["pack_slug"]: s for s in pack["here"]}
    # Agents keep v1, the new one is off, and the one that is gone stays.
    assert here["tdd"]["approved_version"] == 1 and here["tdd"]["latest"]["number"] == 2
    assert here["tdd"]["latest"]["status"] == "in_review"
    assert not here["ship"]["allowed"] and here["scan"]["approved_version"] == 1
    r = await client.get(f"{URL}/tools/changes", headers=admin.headers)
    assert r.json()["skills"] == []


async def test_an_update_never_writes_over_what_someone_is_writing(
    client: AsyncClient, admin: Actor, github: FakeGitHub
) -> None:
    await install(client, admin)
    mine = {"files": [{"path": "SKILL.md", "content": "# My way"}], "note": "Mine"}
    await client.post("/api/v1/skills/tdd/versions", headers=admin.headers, json=mine)
    await moved(github, **{"skills/tdd/SKILL.md": skill("tdd", "Second.")})
    await client.post(f"{URL}/tools/update", headers=admin.headers, json={"commit": SECOND})
    r = await client.get("/api/v1/skills/tdd", headers=admin.headers)
    assert [(v["number"], v["status"]) for v in r.json()["versions"]] == [
        (3, "in_review"),
        (2, "draft"),
        (1, "approved"),
    ]
    # A newer commit takes the place of the one that waits.
    third = "c" * 40
    github.commits[third] = {
        **github.commits[SECOND],
        "skills/tdd/SKILL.md": skill("tdd", "Third."),
    }
    github.head = third
    r = await client.post(f"{URL}/tools/update", headers=admin.headers, json={"commit": SECOND})
    assert r.status_code == 409 and r.json()["type"].endswith("/skill_pack_moved")
    await client.post(f"{URL}/tools/update", headers=admin.headers, json={"commit": third})
    r = await client.get("/api/v1/skills/tdd/versions/3", headers=admin.headers)
    assert "Third." in r.json()["files"][0]["content"] and r.json()["note"] == "commit ccccccc"


async def test_only_admins_change_packages(
    client: AsyncClient, admin: Actor, github: FakeGitHub
) -> None:
    await install(client, admin)
    mona = await bearer_for_new_human(client, admin, "monica")
    for r in (
        await client.post(f"{URL}/tools/install", headers=mona.headers, json={}),
        await client.get(f"{URL}/tools/changes", headers=mona.headers),
        await client.post(f"{URL}/tools/update", headers=mona.headers, json={"commit": SECOND}),
        await client.delete(f"{URL}/tools", headers=mona.headers),
    ):
        assert r.status_code == 403, r.text


async def test_over_mcp(
    client: AsyncClient, admin: Actor, github: FakeGitHub, mcp_for: McpFor
) -> None:
    mona = await bearer_for_new_human(client, admin, "monica")
    r = await client.patch(
        "/api/v1/users/monica", headers=admin.headers, json={"is_instance_admin": True}
    )
    assert r.status_code == 200, r.text
    async with mcp_for(mona) as mcp:
        (listed,) = payload(await mcp.call_tool("list_skill_packs", {}))
        assert listed["skills"] == 2 and listed["installed"] is None
        done = payload(await mcp.call_tool("install_skill_pack", {"pack": "tools"}))
        assert done["skills"] == ["tdd"] and done["turned_off"] == ["scan"]
        (seen,) = payload(await mcp.call_tool("list_skill_packs", {"pack": "tools"}))
        scan = next(s for s in seen["skills"] if s["skill"] == "scan")
        assert scan["risk"] == "high" and scan["allowed"] is False
        r = await mcp.call_tool("allow_skill", {"slug": "scan"})
        assert payload(r)["allowed"] is True

        await moved(github, **{"skills/tdd/SKILL.md": skill("tdd", "Second.")})
        looked = payload(await mcp.call_tool("update_skill_pack", {"pack": "tools"}))
        assert looked["commit"] == SECOND and not looked["sent_to_approve"]
        args = {"pack": "tools", "commit": SECOND}
        assert payload(await mcp.call_tool("update_skill_pack", args))["sent_to_approve"]
        gone = payload(await mcp.call_tool("uninstall_skill_pack", {"pack": "tools"}))
        assert sorted(gone["removed"]) == ["scan", "tdd"]
        again = await mcp.call_tool("uninstall_skill_pack", {"pack": "tools"})
        assert "not installed" in error_text(again)
