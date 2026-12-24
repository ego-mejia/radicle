"""Finding visuals and saving one on its own (RAD-204, ADR 0076)."""

import io
from pathlib import Path
from typing import Any

import pytest
from httpx import AsyncClient
from PIL import Image
from sqlalchemy import select, update
from sqlalchemy.ext.asyncio import AsyncSession

from radicle.folio.db.models import FolioChunk
from radicle.folio.services import rag
from radicle.platform.services.embedder import EmbedderUnavailable
from tests.conftest import Team, run_jobs
from tests.fake_embedder import activate_fake, fake_models
from tests.integration.folio_helpers import API, METADATA

SVG = (
    '<?xml version="1.0"?>\n<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 9 9">'
    '<text fill="var(--rdc-text)">Bodega</text></svg>'
)
ABOUT = {
    "title": "Mapa de la bodega",
    "description": "Dónde va cada producto en la bodega, para surtir un pedido sin preguntar.",
    "tags": "bodega, #Pedidos",
    "project": "pa",
    "language": "es",
}
PAGE = """# Servicios

```mermaid{caption="Servicios en Docker" description="API, worker y Postgres" tags=docker}
flowchart LR
  api[API] --> db[Postgres]
```

```chart{kind=bar title="Ventas" description="Ventas por mes"}
| Mes | Ventas |
| --- | --- |
| Ene | 4 |
```
"""


@pytest.fixture
async def docs(client: AsyncClient, db: AsyncSession, team: Team) -> str:
    """A published page with a diagram and a chart; its id."""
    i = team.instance.headers
    await client.post(f"{API}/spaces", headers=i, json={"key": "docs", "name": "Docs"})
    body = {"space": "docs", "kind": "page", "title": "Guía de infraestructura"}
    node = (await client.post(f"{API}/nodes", headers=i, json=body)).json()["id"]
    draft = {"content_md": PAGE, "metadata": METADATA}
    assert (await client.put(f"{API}/nodes/{node}/draft", headers=i, json=draft)).is_success
    assert (await client.post(f"{API}/nodes/{node}/publish", headers=i, json={})).is_success
    await run_jobs(db)
    return str(node)


async def find(client: AsyncClient, headers: dict[str, str], **params: Any) -> dict[str, Any]:
    r = await client.get(f"{API}/visuals", headers=headers, params=params)
    assert r.status_code == 200, r.text
    found: dict[str, Any] = r.json()
    return found


async def test_finds_a_visual_by_what_it_shows(client: AsyncClient, team: Team, docs: str) -> None:
    v = team.viewer.headers
    found = await find(client, v, q="diagrama de postgres")
    assert [i["title"] for i in found["items"]] == ["Servicios en Docker"]
    hit = found["items"][0]
    assert hit["kind"] == "diagram" and hit["tags"] == ["docker"] and hit["similarity"] is None
    assert (hit["page"], hit["author"]) == ("Guía de infraestructura", team.instance.handle)
    assert hit["url"].endswith("#servicios") and hit["published_at"]
    assert hit["block"]["type"] == "diagram"
    one = await client.get(f"{API}/visuals/{hit['id']}", headers=v)
    assert one.json()["block"] == hit["block"] and one.json()["thumbnail"] is None

    every = await find(client, v)
    assert every["kinds"] == [{"value": "diagram", "count": 1}, {"value": "chart", "count": 1}]
    assert len((await find(client, v, kind="chart"))["items"]) == 1
    assert len((await find(client, v, tag="#docker"))["items"]) == 1
    assert (await find(client, v, space="otro"))["items"] == []
    # The pages' own search still answers once per page, and the space counts them.
    r = await client.get(f"{API}/search", headers=v, params={"q": "docker"})
    assert len(r.json()["items"]) == 1
    r = await client.get(f"{API}/spaces/docs/overview", headers=v)
    count = {s["key"]: s["count"] for s in r.json()["sections"]}
    assert count["visuals"] == 2


async def test_by_meaning_and_without_the_model(
    client: AsyncClient,
    db: AsyncSession,
    team: Team,
    monkeypatch: pytest.MonkeyPatch,
    tmp_path: Path,
) -> None:
    with fake_models(monkeypatch, tmp_path):
        await activate_fake(db)
        i = team.instance.headers
        await client.post(f"{API}/spaces", headers=i, json={"key": "docs", "name": "Docs"})
        r = await client.post(f"{API}/spaces/docs/visuals", headers=i, data=ABOUT | {"code": SVG})
        assert r.status_code == 201, r.text
        await run_jobs(db)
        found = (await find(client, i, q="dónde va cada producto en la bodega"))["items"]
        assert found and found[0]["similarity"] > 0.3

        async def closed(*_: object) -> None:
            raise EmbedderUnavailable("closed")

        monkeypatch.setattr("radicle.folio.services.vectors.queries", closed)
        [only] = (await find(client, i, q="bodega"))["items"]
        assert only["similarity"] is None


async def test_save_one_on_its_own(client: AsyncClient, team: Team) -> None:
    i = team.instance.headers
    await client.post(f"{API}/spaces", headers=i, json={"key": "docs", "name": "Docs"})
    file = {"file": ("bodega.svg", SVG.encode(), "image/svg+xml")}
    r = await client.post(f"{API}/spaces/docs/visuals", headers=i, data=ABOUT, files=file)
    assert r.status_code == 201 and r.json()["published"], r.text
    picture = io.BytesIO()
    Image.new("RGB", (900, 600), "#C6F432").save(picture, "PNG")
    file = {"file": ("foto.png", picture.getvalue(), "image/png")}
    photo = ABOUT | {"title": "Foto de la bodega", "kind": "image"}
    r = await client.post(f"{API}/spaces/docs/visuals", headers=i, data=photo, files=file)
    assert r.status_code == 201, r.text
    found = (await find(client, i, q="bodega", project="PA"))["items"]
    assert {(v["title"], v["kind"], v["project"]) for v in found} == {
        ("Mapa de la bodega", "diagram", "PA"),
        ("Foto de la bodega", "image", "PA"),
    }
    assert all(v["tags"] == ["bodega", "pedidos"] for v in found)
    drawn = next(v for v in found if v["kind"] == "diagram")
    assert drawn["block"]["attrs"]["code"].startswith("<svg xmlns")  # without the <?xml?>
    image = next(v for v in found if v["kind"] == "image")
    r = await client.get(f"{API}/visuals/{image['id']}?thumbnail=true", headers=i)
    assert r.json()["thumbnail"].startswith("data:image/webp;base64,")


@pytest.mark.parametrize(
    ("sent", "says"),
    [
        ({}, "as a file or as code"),
        ({"code": "solo texto"}, "Send an SVG, HTML"),
        ({"code": "```python\nprint(1)\n```"}, "not a diagram or a chart"),
        ({"code": '<svg><image href="https://x.io/a.png"/></svg>'}, "https://x.io/a.png"),
        ({"code": SVG, "description": "Corta"}, "description"),
    ],
)
async def test_says_what_is_missing(
    client: AsyncClient, team: Team, sent: dict[str, str], says: str
) -> None:
    i = team.instance.headers
    await client.post(f"{API}/spaces", headers=i, json={"key": "docs", "name": "Docs"})
    r = await client.post(f"{API}/spaces/docs/visuals", headers=i, data=ABOUT | sent)
    assert r.status_code == 422 and says in r.json()["detail"]


async def test_only_what_you_can_see(
    client: AsyncClient, db: AsyncSession, team: Team, docs: str
) -> None:
    i, v = team.instance.headers, team.viewer.headers
    hit = (await find(client, v, q="docker"))["items"][0]
    r = await client.post(f"{API}/spaces/docs/visuals", headers=v, data=ABOUT | {"code": SVG})
    assert r.status_code == 403
    body = {"view": [{"grantee_type": "user", "grantee": "fernando"}]}
    r = await client.put(f"{API}/nodes/{docs}/restrictions", headers=i, json=body)
    assert r.status_code == 200, r.text
    assert await find(client, v, q="docker") == {"items": [], "kinds": []}
    assert (await client.get(f"{API}/visuals/{hit['id']}", headers=v)).status_code == 404
    r = await client.get(f"{API}/visuals/no-es-un-id", headers=i)
    assert r.status_code == 404 and r.json()["type"].endswith("visual_not_found")
    client.cookies.clear()
    assert (await client.get(f"{API}/visuals")).status_code == 401


async def test_pages_from_before_get_theirs(
    client: AsyncClient, db: AsyncSession, team: Team, docs: str
) -> None:
    old = select(FolioChunk).where(FolioChunk.node_id == docs)
    for chunk in list(await db.scalars(old)):
        if chunk.visual:
            await db.delete(chunk)
    await db.flush()
    await db.execute(update(FolioChunk).values(metadata_=FolioChunk.metadata_.op("-")("visuals")))
    assert (await find(client, team.viewer.headers))["items"] == []
    await rag.catch_up(db)
    assert "folio_reindex_node" in await run_jobs(db)
    assert len((await find(client, team.viewer.headers))["items"]) == 2
    await rag.catch_up(db)
    assert await run_jobs(db) == []  # once


async def test_the_project_gallery_shows_its_visuals(
    client: AsyncClient, db: AsyncSession, team: Team
) -> None:
    i = team.instance.headers
    await client.post(f"{API}/spaces", headers=i, json={"key": "docs", "name": "Docs"})
    url = "/api/v1/projects/PA/view-blocks?block=visuals&lang=es"
    [block] = (await client.get(url, headers=i)).json()["items"]
    assert not block["live"] and "diagrama de los servicios" in block["prompt"]
    r = await client.post(f"{API}/spaces/docs/visuals", headers=i, data=ABOUT | {"code": SVG})
    assert r.status_code == 201, r.text
    await run_jobs(db)
    [block] = (await client.get(url, headers=i)).json()["items"]
    assert block["live"] and block["tool"] == "search_visuals"
    assert block["example"]["items"][0]["title"] == "Mapa de la bodega"
    assert "¿Tienes el diagrama “Mapa de la bodega” de" in block["prompt"]
