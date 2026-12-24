"""RAD-195 (ADR 0077): what is deleted from a space can be put back."""

from typing import Any

import pytest
from httpx import AsyncClient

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
