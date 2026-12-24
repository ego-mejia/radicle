"""Images on notebook entries: add a screenshot, read it back, remove it; only the owner."""

from httpx import AsyncClient

from radicle.docket.services import notebook_images
from tests.conftest import Team
from tests.integration.test_attachments import png
from tests.integration.test_notebook import API, add


async def upload(client: AsyncClient, headers: dict, entry: dict, data: bytes, name: str):  # type: ignore[no-untyped-def]
    files = {"file": (name, data, "application/octet-stream")}
    return await client.post(f"{API}/{entry['id']}/images", headers=headers, files=files)


async def test_add_read_and_remove_images(client: AsyncClient, board: Team) -> None:
    h = board.member.headers
    [entry] = await add(client, h, {"text": "El tablero se ve cortado en el iPad"})
    r = await upload(client, h, entry, png(3000, 1500), "../captura ipad.png")
    assert r.status_code == 201, r.text
    [image] = r.json()["images"]
    assert image["filename"] == "captura ipad.png" and image["mime_type"] == "image/png"
    assert (image["width"], image["height"]) == (2048, 1024)
    assert image["url"] == f"{API}/{entry['id']}/images/{image['id']}"
    shown = await client.get(image["url"], headers=h)
    assert shown.status_code == 200 and shown.headers["content-type"] == "image/png"
    assert len(shown.content) == image["size_bytes"]
    listed = (await client.get(API, headers=h)).json()["items"][0]
    assert listed["images"] == [image]

    second = await upload(client, h, entry, png(40, 30, fmt="JPEG"), "pizarra.jpg")
    assert [i["mime_type"] for i in second.json()["images"]] == ["image/png", "image/jpeg"]
    r = await client.delete(image["url"], headers=h)
    assert r.status_code == 200 and [i["filename"] for i in r.json()["images"]] == ["pizarra.jpg"]
    assert (await client.get(image["url"], headers=h)).status_code == 404
    assert (await client.delete(f"{API}/{entry['id']}", headers=h)).status_code == 204


async def test_image_errors(client: AsyncClient, board: Team, monkeypatch) -> None:  # type: ignore[no-untyped-def]
    h = board.member.headers
    [entry] = await add(client, h, {"text": "Captura"})
    r = await upload(client, h, entry, b"%PDF-1.4 not an image", "doc.pdf")
    assert r.status_code == 422 and "Only images" in r.json()["detail"]
    r = await upload(client, h, entry, b"\x89PNG\r\n\x1a\nbroken", "rota.png")
    assert r.status_code == 422 and r.json()["errors"][0]["message"] == "invalid image"
    monkeypatch.setattr(notebook_images, "MAX_IMAGES", 1)
    assert (await upload(client, h, entry, png(10, 10), "a.png")).status_code == 201
    r = await upload(client, h, entry, png(10, 10), "b.png")
    assert r.status_code == 422 and "at most 1 images" in r.json()["detail"]
    missing = "00000000-0000-0000-0000-000000000000"
    r = await client.get(f"{API}/{entry['id']}/images/{missing}", headers=h)
    assert r.status_code == 404 and "not on this entry" in r.json()["detail"]


async def test_images_are_only_yours(client: AsyncClient, board: Team) -> None:
    [entry] = await add(client, board.member.headers, {"text": "Mío"})
    r = await upload(client, board.member.headers, entry, png(20, 20), "mia.png")
    url = r.json()["images"][0]["url"]
    other = board.viewer.headers
    assert (await client.get(url, headers=other)).status_code == 404
    assert (await client.delete(url, headers=other)).status_code == 404
    assert (await upload(client, other, entry, png(20, 20), "x.png")).status_code == 404
    async with AsyncClient(transport=client._transport, base_url="http://test") as anonymous:
        assert (await anonymous.get(url)).status_code == 401
    assert (await client.get(url, headers=board.member.headers)).status_code == 200
