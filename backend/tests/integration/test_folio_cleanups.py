"""RAD-195 (ADR 0077): a plan to tidy a space, from what stands out to what it may say."""

from datetime import timedelta
from typing import Any

import pytest
from httpx import AsyncClient
from sqlalchemy import update
from sqlalchemy.ext.asyncio import AsyncSession

from radicle.folio.db.models import FolioDraft, FolioNode
from radicle.platform.db.models import utcnow
from tests.conftest import Actor, Team
from tests.integration.folio_helpers import API, agent_can_write, publish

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
