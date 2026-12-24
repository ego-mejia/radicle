"""Packages added with a link to GitHub (RAD-210, ADR 0081)."""

from typing import Any

import pytest
from httpx import AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession

from radicle.docket.services import skill_review
from radicle.docket.services.skill_review import Review
from tests.conftest import Actor, bearer_for_new_human, run_jobs
from tests.fake_github import FIRST, SECOND, FakeGitHub, skill
from tests.mcp.conftest import McpFor, error_text, payload
from tests.mcp.conftest import mcp_for as mcp_for

URL = "/api/v1/skill-packs"
LINK = "https://github.com/monica/tools/tree/main/skills"


@pytest.fixture
def github(monkeypatch: pytest.MonkeyPatch) -> FakeGitHub:
    fake = FakeGitHub().install(monkeypatch)
    fake.branches = {"main": FIRST}
    return fake


@pytest.fixture(autouse=True)
def said(monkeypatch: pytest.MonkeyPatch) -> dict[str, Review]:
    """What the review says of each skill, by a word of its text."""
    out = {name: Review("low", [], "SkillSpector 2.4.1") for name in ("tdd", "scan", "draft")}

    async def review(files: dict[str, str]) -> Review:
        return next((r for name, r in out.items() if f"# {name}" in files["SKILL.md"]), Review())

    monkeypatch.setattr(skill_review, "review", review)
    return out


async def add(
    client: AsyncClient, db: AsyncSession, admin: Actor, url: str = LINK
) -> dict[str, Any]:
    r = await client.post(URL, headers=admin.headers, json={"url": url})
    assert r.status_code == 202, r.text
    assert r.json()["link"]["state"] == "reading" and r.json()["skills"] == []
    await run_jobs(db)
    return await get(client, admin, r.json()["id"])


async def get(client: AsyncClient, admin: Actor, pack: str) -> dict[str, Any]:
    r = await client.get(f"{URL}/{pack}", headers=admin.headers)
    assert r.status_code == 200, r.text
    found: dict[str, Any] = r.json()
    return found


async def install(client: AsyncClient, admin: Actor, pack: str, **body: Any) -> Any:
    return await client.post(f"{URL}/{pack}/install", headers=admin.headers, json=body)


def ends(r: Any, status: int, code: str) -> bool:
    return bool(r.status_code == status and r.json()["type"].endswith(f"/{code}"))


async def test_reads_the_folder_and_installs_nothing(
    client: AsyncClient, admin: Actor, db: AsyncSession, github: FakeGitHub
) -> None:
    pack = await add(client, db, admin)
    assert (pack["id"], pack["name"]) == ("monica-tools-skills", "tools")
    assert pack["repo"] == "monica/tools" and pack["commit"] == FIRST
    assert pack["license"] == "MIT" and pack["about"] == {"en": "Tools for agents."}
    assert pack["reviewer"] == "SkillSpector 2.4.1" and pack["installed"] is None
    assert [(s["slug"], s["description"], s["files"], s["risk"]) for s in pack["skills"]] == [
        ("draft", "Says how: draft.", 1, "low"),
        ("scan", "Says how: scan.", 1, "low"),
        ("tdd", "Says how: tdd.", 2, "low"),
    ]
    assert all(s["kind"] is None for s in pack["skills"])
    link = pack["link"]
    assert (link["state"], link["done"], link["total"], link["error"]) == ("ready", 3, 3, None)
    assert (link["ref"], link["folder"], link["doubts"]) == ("main", "skills", [])
    r = await client.get("/api/v1/skills", headers=admin.headers)
    assert not [s for s in r.json() if s["pack"]], "reading it installs nothing"
    # It is listed before the ones Radicle offers.
    mona = await bearer_for_new_human(client, admin, "monica")
    listed = (await client.get(URL, headers=mona.headers)).json()
    assert [p["id"] for p in listed] == ["monica-tools-skills", "tools"]
    assert listed[1]["link"] is None
    r = await client.get(f"{URL}/{pack['id']}/picture", headers=mona.headers)
    assert r.status_code == 200 and r.headers["content-type"] == "image/jpeg"
    assert r.headers["x-content-type-options"] == "nosniff" and r.content[:2] == b"\xff\xd8"


async def test_clean_ones_install_like_any_other(
    client: AsyncClient, admin: Actor, db: AsyncSession, github: FakeGitHub
) -> None:
    pack = await add(client, db, admin)
    r = await install(client, admin, pack["id"])
    assert r.status_code == 201, r.text
    assert sorted(s["slug"] for s in r.json()["here"]) == ["draft", "scan", "tdd"]
    assert all(s["allowed"] and s["approved_version"] == 1 for s in r.json()["here"])
    # The branch it points to is the one that says what changed.
    github.commits[SECOND] = {
        **github.commits[FIRST],
        "skills/tdd/SKILL.md": skill("tdd", "Second."),
    }
    changes = f"{URL}/{pack['id']}/changes"
    assert (await client.get(changes, headers=admin.headers)).json()["skills"] == []
    github.branches["main"] = SECOND
    (change,) = (await client.get(changes, headers=admin.headers)).json()["skills"]
    assert (change["slug"], change["action"], change["files"]) == ("tdd", "changed", ["SKILL.md"])
    # Pasting the link again changes nothing while it is installed.
    r = await client.post(URL, headers=admin.headers, json={"url": LINK})
    assert r.status_code == 202 and r.json()["link"]["state"] == "ready"
    r = await client.delete(f"{URL}/{pack['id']}/link", headers=admin.headers)
    assert ends(r, 409, "skill_pack_installed")


async def test_asks_before_installing_what_nobody_can_vouch_for(
    client: AsyncClient,
    admin: Actor,
    db: AsyncSession,
    github: FakeGitHub,
    said: dict[str, Review],
) -> None:
    github.about["license"] = None
    said["scan"] = Review("high", ["data_exfiltration"], "SkillSpector 2.4.1")
    said["draft"] = Review()
    pack = await add(client, db, admin)
    assert pack["license"] is None
    assert pack["link"]["doubts"] == ["license", "unreviewed", "findings"]
    risks = {s["slug"]: (s["risk"], s["found"]) for s in pack["skills"]}
    assert risks["scan"] == ("high", ["data_exfiltration"]) and risks["draft"] == ("unknown", [])
    r = await install(client, admin, pack["id"])
    assert ends(r, 409, "skill_pack_needs_ok")
    assert "no license" in r.json()["detail"] and "scan" in r.json()["detail"]
    assert [e["message"] for e in r.json()["errors"]] == ["license", "unreviewed", "findings"]
    # Only what is asked for counts.
    r = await install(client, admin, pack["id"], skills=["tdd"])
    assert [e["message"] for e in r.json()["errors"]] == ["license"]
    assert (await get(client, admin, pack["id"]))["installed"] is None
    r = await install(client, admin, pack["id"], accept=True)
    assert r.status_code == 201, r.text
    allowed = {s["slug"]: s["allowed"] for s in r.json()["here"]}
    assert allowed == {"draft": True, "scan": False, "tdd": True}


async def test_says_why_it_could_not_be_read_and_reads_it_again(
    client: AsyncClient, admin: Actor, db: AsyncSession, github: FakeGitHub
) -> None:
    github.commits[SECOND] = {"README.md": "# Nothing"}
    github.branches["main"] = SECOND
    pack = await add(client, db, admin)
    assert pack["link"]["state"] == "failed" and "no skill there" in pack["link"]["error"]
    assert not pack["link"]["picture"] and pack["link"]["doubts"] == []
    assert ends(await install(client, admin, pack["id"]), 409, "skill_pack_not_ready")
    r = await client.get(f"{URL}/{pack['id']}/picture", headers=admin.headers)
    assert ends(r, 404, "skill_pack_not_found")
    github.branches["main"] = FIRST
    again = await add(client, db, admin, "github.com/Monica/tools/tree/main/skills/")
    assert again["id"] == pack["id"] and again["link"]["state"] == "ready"


async def test_a_wrong_link_or_no_connection_adds_nothing(
    client: AsyncClient, admin: Actor, github: FakeGitHub
) -> None:
    r = await client.post(URL, headers=admin.headers, json={"url": "https://example.com/a/b"})
    assert ends(r, 422, "invalid_link") and r.json()["errors"][0]["field"] == "url"
    github.down = True
    r = await client.post(URL, headers=admin.headers, json={"url": LINK})
    assert ends(r, 503, "github_unavailable")
    assert len((await client.get(URL, headers=admin.headers)).json()) == 1


async def test_takes_it_off_the_list(
    client: AsyncClient, admin: Actor, db: AsyncSession, github: FakeGitHub
) -> None:
    pack = await add(client, db, admin)
    link = f"{URL}/{pack['id']}/link"
    assert (await client.delete(link, headers=admin.headers)).status_code == 204
    assert ends(await client.delete(link, headers=admin.headers), 404, "skill_pack_not_found")
    r = await client.delete(f"{URL}/tools/link", headers=admin.headers)
    assert ends(r, 404, "skill_pack_not_found")
    # One taken off while it was being read stays off.
    r = await client.post(URL, headers=admin.headers, json={"url": LINK})
    await client.delete(link, headers=admin.headers)
    await run_jobs(db)
    assert len((await client.get(URL, headers=admin.headers)).json()) == 1


async def test_only_admins_add_and_remove(
    client: AsyncClient, admin: Actor, db: AsyncSession, github: FakeGitHub
) -> None:
    pack = await add(client, db, admin)
    mona = await bearer_for_new_human(client, admin, "monica")
    link = f"{URL}/{pack['id']}/link"
    for headers, status in ((mona.headers, 403), ({}, 401)):
        client.cookies.clear()
        r = await client.post(URL, headers=headers, json={"url": LINK})
        assert r.status_code == status, r.text
        assert (await client.delete(link, headers=headers)).status_code == status
    r = await client.get(f"{URL}/{pack['id']}/picture")
    assert r.status_code == 401


async def test_its_skills_are_found_by_what_they_do(
    client: AsyncClient, admin: Actor, db: AsyncSession, github: FakeGitHub
) -> None:
    await add(client, db, admin)
    r = await client.get("/api/v1/skill-search", headers=admin.headers, params={"q": "draft"})
    (found,) = r.json()["items"]
    assert (found["slug"], found["pack"], found["installed"]) == (
        "draft",
        "monica-tools-skills",
        False,
    )


async def test_over_mcp(
    client: AsyncClient,
    admin: Actor,
    db: AsyncSession,
    github: FakeGitHub,
    said: dict[str, Review],
    mcp_for: McpFor,
) -> None:
    said["scan"] = Review("medium", ["tool_misuse"], "SkillSpector 2.4.1")
    mona = await bearer_for_new_human(client, admin, "monica")
    async with mcp_for(mona) as mcp:
        refused = await mcp.call_tool("add_skill_pack", {"url": LINK})
        assert "admin" in error_text(refused)
        await client.patch(
            "/api/v1/users/monica", headers=admin.headers, json={"is_instance_admin": True}
        )
        asked = payload(await mcp.call_tool("add_skill_pack", {"url": LINK}))
        assert asked["link"]["state"] == "reading"
        await run_jobs(db)
        pack = {"pack": asked["id"]}
        (seen,) = payload(await mcp.call_tool("list_skill_packs", pack))
        assert seen["link"]["state"] == "ready" and seen["link"]["doubts"] == ["findings"]
        assert "accept: true" in error_text(await mcp.call_tool("install_skill_pack", pack))
        done = payload(await mcp.call_tool("install_skill_pack", {**pack, "accept": True}))
        assert done["skills"] == ["draft", "scan", "tdd"]
        gone = payload(await mcp.call_tool("uninstall_skill_pack", pack))
        assert len(gone["removed"]) == 3
        off = payload(await mcp.call_tool("uninstall_skill_pack", pack))
        assert off == {"removed": [], "off_the_list": True}
        assert "No package" in error_text(await mcp.call_tool("uninstall_skill_pack", pack))
