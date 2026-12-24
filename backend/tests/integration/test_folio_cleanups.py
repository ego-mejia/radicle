"""RAD-195 (ADR 0077): a plan to tidy a space, from what stands out to undoing it."""

from datetime import timedelta
from typing import Any

import pytest
from httpx import AsyncClient
from sqlalchemy import select, update
from sqlalchemy.ext.asyncio import AsyncSession

from radicle.folio.db.models import FolioDraft, FolioNode
from radicle.platform.db.models import Notification, utcnow
from tests.conftest import Actor, Team, run_jobs
from tests.integration.folio_helpers import API, agent_can_write, publish
from tests.mcp.conftest import error_text, folio_mcp, payload

LONG = " ".join(
    f"Paso {n}: levanta el contenedor número {n} y revisa su registro." for n in range(9)
)


class Space:
    """A space with rubbish, and what tests do to it."""

    def __init__(self, client: AsyncClient, team: Team) -> None:
        self.client, self.team, self.ids = client, team, dict[str, str]()

    async def page(
        self, title: str, md: str | None = None, *, parent: str | None = None, kind: str = "page"
    ) -> str:
        body = {"space": "eng", "kind": kind, "title": title, "parent": self.ids.get(parent or "")}
        r = await self.client.post(f"{API}/nodes", headers=self.team.instance.headers, json=body)
        assert r.status_code == 201, r.text
        self.ids[title] = r.json()["id"]
        if md is not None:
            await publish(self.client, self.team, self.ids[title], md=md)
        return self.ids[title]

    async def propose(self, *changes: dict[str, Any], who: Actor | None = None) -> dict[str, Any]:
        r = await self.send(*changes, who=who)
        assert r.status_code == 201, r.text
        plan: dict[str, Any] = r.json()
        return plan

    async def send(self, *changes: dict[str, Any], who: Actor | None = None) -> Any:
        named = [
            {"reason": "Sobra"}
            | {
                k: self.ids.get(v, v) if k in ("page", "into", "parent") else v
                for k, v in c.items()
            }
            for c in changes
        ]
        headers = (who or self.team.agent).headers
        body = {"summary": "Limpieza", "changes": named}
        return await self.client.post(f"{API}/spaces/eng/cleanups", headers=headers, json=body)

    async def do(self, plan: dict[str, Any], verb: str, body: Any = None) -> dict[str, Any]:
        r = await self.client.post(
            f"{API}/cleanups/{plan['id']}/{verb}", headers=self.team.instance.headers, json=body
        )
        assert r.status_code == 200, r.text
        out: dict[str, Any] = r.json()
        return out

    async def get(self, path: str, who: Actor | None = None) -> Any:
        r = await self.client.get(f"{API}{path}", headers=(who or self.team.instance).headers)
        assert r.status_code == 200, r.text
        return r.json()

    async def tree(self) -> dict[str, Any]:
        def walk(items: list[dict[str, Any]]) -> dict[str, Any]:
            return {i["title"]: walk(i["children"]) for i in items}

        return walk(await self.get("/spaces/eng/tree"))


@pytest.fixture
async def eng(client: AsyncClient, team: Team) -> Space:
    i = team.instance.headers
    await client.post(f"{API}/spaces", headers=i, json={"key": "eng", "name": "Ingeniería"})
    await agent_can_write(client, team, "eng")
    space = Space(client, team)
    await space.page("Archivo", kind="folder")
    await space.page("Untitled (2)")
    await space.page("Guía de Docker", LONG)
    await space.page("Directivas de Docker", f"{LONG} Y no uses latest.")
    await space.page("notas mtg", "Se habló del lanzamiento con el equipo.")
    return space


async def test_what_stands_out(client: AsyncClient, db: AsyncSession, eng: Space) -> None:
    old = utcnow() - timedelta(days=90)
    await db.execute(
        update(FolioNode).where(FolioNode.title == "Untitled (2)").values(updated_at=old)
    )
    await db.execute(update(FolioDraft).values(updated_at=old))
    await db.commit()
    found = await eng.get("/spaces/eng/cleanup-scan", eng.team.agent)
    signals = {i["title"]: i["signals"] for i in found["items"]}
    assert signals == {
        "Archivo": ["empty"],
        "Directivas de Docker": ["alike"],
        "Guía de Docker": ["alike"],
        "notas mtg": [],
        "Untitled (2)": ["empty", "untitled", "forgotten_draft"],
    }
    docker = next(i for i in found["items"] if i["title"] == "Guía de Docker")
    assert docker["alike"][0]["title"] == "Directivas de Docker" and docker["words"] > 50
    guess = found["estimate"]
    assert (found["pages"], found["flagged"]) == (4, 3)  # the folder is not a page
    assert 0 < guess["minutes"] < guess["minutes_max"] and guess["tokens"] <= guess["tokens_max"]
    r = await client.get(f"{API}/spaces/eng/cleanup-scan", headers=eng.team.viewer.headers)
    assert r.status_code == 403  # drafts and reads are for who writes there


async def test_a_plan_changes_only_what_is_marked_and_can_be_undone(
    client: AsyncClient, db: AsyncSession, eng: Space
) -> None:
    before = await eng.tree()
    plan = await eng.propose(
        {"action": "trash", "page": "Untitled (2)"},
        {
            "action": "merge",
            "page": "Guía de Docker",
            "into": "Directivas de Docker",
            "content_md": "Todo junto.",
        },
        {"action": "move", "page": "notas mtg", "parent": "Archivo"},
        {"action": "rename", "page": "notas mtg", "title": "Reunión con Mónica"},
    )
    assert plan["status"] == "pending" and not plan["can_decide"]
    assert await eng.tree() == before
    waiting = (await eng.get("/cleanups?status=pending"))["items"]
    assert [p["id"] for p in waiting] == [plan["id"]] and waiting[0]["can_decide"]
    merge = await eng.get(f"/cleanups/{plan['id']}/changes/1")
    assert {b["op"] for b in merge["blocks"]} == {"added", "removed"}

    done = await eng.do(plan, "apply", {"changes": [1, 2, 3]})
    assert [c["state"] for c in done["changes"]] == ["skipped", "applied", "applied", "applied"]
    assert await eng.tree() == {
        "Archivo": {"Reunión con Mónica": {}},
        "Untitled (2)": {},
        "Directivas de Docker": {},
    }
    stays = await eng.get(f"/nodes/{eng.ids['Directivas de Docker']}")
    assert stays["version"] == 2 and "Todo junto." in str(stays["content_json"])
    gone = await client.get(
        f"{API}/nodes/{eng.ids['Guía de Docker']}", headers=eng.team.viewer.headers
    )
    assert gone.status_code == 404 and gone.json()["merged_into"] == stays["id"]
    trashed = (await eng.get("/spaces/eng/trash"))["items"]
    assert [(t["title"], t["merged_into"]["title"]) for t in trashed] == [
        ("Guía de Docker", "Directivas de Docker")
    ]
    # What a person left out is not proposed again.
    scan = await eng.get("/spaces/eng/cleanup-scan", eng.team.agent)
    assert {i["title"]: i["said_no"] for i in scan["items"] if i["said_no"]} == {
        "Untitled (2)": ["trash"]
    }

    undone = await eng.do(plan, "undo")
    assert undone["status"] == "undone"
    assert [c["state"] for c in undone["changes"]] == ["skipped", "undone", "undone", "undone"]
    assert await eng.tree() == before
    back = await eng.get(f"/nodes/{eng.ids['Directivas de Docker']}")
    assert back["version"] == 3 and "Todo junto." not in str(back["content_json"])
    await run_jobs(db)


async def test_what_changed_since_is_said_and_stays(client: AsyncClient, eng: Space) -> None:
    i = eng.team.instance.headers
    plan = await eng.propose(
        {"action": "rename", "page": "notas mtg", "title": "Reunión"},
        {"action": "archive", "page": "Guía de Docker"},
        {
            "action": "merge",
            "page": "Untitled (2)",
            "into": "Directivas de Docker",
            "content_md": "Nada",
        },
    )
    await client.put(
        f"{API}/nodes/{eng.ids['Directivas de Docker']}/draft",
        headers=i,
        json={"content_md": "Alguien está escribiendo"},
    )
    done = await eng.do(plan, "apply", {"changes": [0, 1, 2]})
    assert [c["state"] for c in done["changes"]] == ["applied", "applied", "failed"]
    assert "nobody published" in done["changes"][2]["error"]
    assert "Untitled (2)" in await eng.tree()  # what failed left nothing half done

    await client.patch(f"{API}/nodes/{eng.ids['notas mtg']}", headers=i, json={"title": "Junta"})
    undone = await eng.do(plan, "undo")
    assert [c["state"] for c in undone["changes"]] == ["applied", "undone", "failed"]
    assert "renamed again" in undone["changes"][0]["error"]
    assert {"Junta", "Guía de Docker"} <= set(await eng.tree())


async def test_what_a_plan_may_not_say(client: AsyncClient, eng: Space) -> None:
    await eng.page("Adentro", "Algo", parent="Guía de Docker")
    await eng.page("Verificada", "Algo")
    r = await client.patch(
        f"{API}/nodes/{eng.ids['Verificada']}/status",
        headers=eng.team.instance.headers,
        json={"status": "verified"},
    )
    assert r.status_code == 200, r.text
    into = {"into": "Directivas de Docker"}
    for said, *changes in (
        ("1 to 100",),
        ("pages inside", {"action": "trash", "page": "Guía de Docker"}),
        ("verified", {"action": "archive", "page": "Verificada"}),
        ("which page stays", {"action": "merge", "page": "notas mtg", "into": None}),
        ("new title", {"action": "rename", "page": "notas mtg", "title": "notas mtg"}),
        ("already there", {"action": "move", "page": "notas mtg", "parent": None}),
        ("Say why", {"action": "trash", "page": "notas mtg", "reason": " "}),
        (
            "another change",
            {"action": "trash", "page": "notas mtg"},
            {"action": "merge", "page": "notas mtg", **into},
        ),
        (
            "isn't published",
            {"action": "merge", "page": "notas mtg", "into": "Untitled (2)", "content_md": "Hola"},
        ),
    ):
        r = await eng.send(*changes)
        assert r.status_code == 422 and said in r.json()["detail"], r.text
    # With the page inside in the plan too, the one outside can go.
    plan = await eng.propose(
        {"action": "trash", "page": "Guía de Docker"}, {"action": "trash", "page": "Adentro"}
    )
    done = await eng.do(plan, "apply", {"changes": [0, 1]})
    assert {c["state"] for c in done["changes"]} == {"applied"}


async def test_who_decides(client: AsyncClient, db: AsyncSession, eng: Space) -> None:
    first = await eng.propose({"action": "trash", "page": "notas mtg"})
    plan = await eng.propose({"action": "trash", "page": "Untitled (2)"})
    assert (await eng.get(f"/cleanups/{first['id']}"))["status"] == "superseded"
    await run_jobs(db)
    notices = list(await db.scalars(select(Notification).where(Notification.link == "/approvals")))
    assert {n.params["space"] for n in notices} == {"Ingeniería"}
    for who, status in ((eng.team.agent, 403), (eng.team.member, 404)):
        for verb in ("apply", "discard", "undo"):
            body = {"changes": [0]} if verb == "apply" else {}
            url = f"{API}/cleanups/{plan['id']}/{verb}"
            r = await client.post(url, headers=who.headers, json=body)
            assert r.status_code == status, (verb, r.text)
    url = f"{API}/cleanups/{plan['id']}"
    i = eng.team.instance.headers
    assert (await client.post(f"{url}/undo", headers=i)).status_code == 409
    assert (await client.post(f"{url}/apply", headers=i, json={"changes": [7]})).status_code == 422
    no = await eng.do(plan, "discard", {"comment": "La estoy usando"})
    assert (no["status"], no["comment"]) == ("discarded", "La estoy usando")
    assert (await client.post(f"{url}/apply", headers=i, json={"changes": [0]})).status_code == 409
    assert (await client.get(f"{url}/changes/0", headers=i)).status_code == 404


async def test_the_trash_gives_pages_back(client: AsyncClient, eng: Space) -> None:
    i = eng.team.instance.headers
    await eng.page("Adentro", "Algo", parent="Guía de Docker")
    for title in ("Adentro", "Guía de Docker"):
        await client.delete(f"{API}/nodes/{eng.ids[title]}", headers=i)
    trashed = (await eng.get("/spaces/eng/trash"))["items"]
    assert [t["title"] for t in trashed] == ["Guía de Docker", "Adentro"]
    assert trashed[0]["deleted_by"] == eng.team.instance.handle
    assert (await eng.get("/spaces/eng/trash", eng.team.viewer))["items"] == []
    url = f"{API}/nodes/{eng.ids['Adentro']}/restore"
    assert (await client.post(url, headers=eng.team.member.headers)).status_code == 404
    assert (await client.post(url, headers=i)).status_code == 200
    assert "Adentro" in await eng.tree()  # its parent is still in the trash
    assert (await client.post(url, headers=i)).status_code == 404


async def test_a_plan_keeps_what_you_cannot_see(client: AsyncClient, eng: Space) -> None:
    """An admin of the space left out of a page decides on the rest without learning about it."""
    i, member = eng.team.instance.headers, eng.team.member
    creator = {"grantee_type": "user", "grantee": member.handle, "role": "creator"}
    await client.post(f"{API}/admin/grants", headers=i, json=creator)
    grants = (await eng.get("/spaces/eng/grants"))["grants"]
    grants.append(
        {"grantee_type": "user", "grantee": member.handle, "permissions": ["view", "admin"]}
    )
    r = await client.put(f"{API}/spaces/eng/grants", headers=i, json={"grants": grants})
    assert r.status_code == 200, r.text
    plan = await eng.propose(
        {"action": "trash", "page": "notas mtg", "reason": "Repite el plan de Mónica"},
        {"action": "trash", "page": "Untitled (2)"},
    )
    only = {"view": [{"grantee_type": "user", "grantee": eng.team.instance.handle}]}
    r = await client.put(f"{API}/nodes/{eng.ids['notas mtg']}/restrictions", headers=i, json=only)
    assert r.status_code == 200, r.text
    seen = await eng.get(f"/cleanups/{plan['id']}", member)
    assert seen["can_decide"] and seen["changes"][0]["page"] is None
    assert "notas" not in str(seen) and "Mónica" not in str(seen)
    r = await client.post(
        f"{API}/cleanups/{plan['id']}/apply", headers=member.headers, json={"changes": [0, 1]}
    )
    assert [c["state"] for c in r.json()["changes"]] == ["failed", "applied"], r.text
    assert "notas" not in r.text


async def test_an_agent_proposes_over_mcp(client: AsyncClient, eng: Space) -> None:
    ids = eng.ids
    async with folio_mcp(client, eng.team.agent) as folio:
        found = payload(await folio.call_tool("scan_space", {"space": "eng"}))
        assert found["pages"] == 4 and f"{ids['notas mtg']} notas mtg" in found["rest"]
        docker = next(p for p in found["stand_out"] if p["id"] == ids["Guía de Docker"])
        assert docker["like"][0]["id"] == ids["Directivas de Docker"] and "reads" not in docker
        change = {"action": "trash", "page": ids["Untitled (2)"], "reason": "Vacía"}
        bad = await folio.call_tool("propose_cleanup", {"space": "eng", "changes": [change] * 2})
        assert "already has another change" in error_text(bad)
        plan = payload(
            await folio.call_tool("propose_cleanup", {"space": "eng", "changes": [change]})
        )
    assert plan["changes"] == 1 and plan["waits_in"] == "/approvals"
    assert (await eng.get(f"/cleanups/{plan['id']}"))["proposed_by"] == eng.team.agent.handle
