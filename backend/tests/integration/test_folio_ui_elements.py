"""UI elements (RAD-193, ADR 0068): writing and publishing them."""

from typing import Any

import pytest
from httpx import AsyncClient

from tests.conftest import Team
from tests.integration.folio_helpers import API, METADATA

PREVIEW = '<style>[data-state="hover"] b{opacity:.5}</style><b style="color:var(--rdc-text)">x</b>'
BUTTON = {
    "title": "Button",
    "description": "Runs an action on the same screen. It has four variants.",
    "category": "actions",
    "language": "en",
    "preview": PREVIEW,
    "code": "<Button>Save</Button>",
    "use": ["One primary action per screen"],
    "avoid": ["To go to another page"],
    "tokens": [{"name": "accentFill", "light": "#C6F432", "dark": "#C6F432"}],
}


@pytest.fixture
async def eng(client: AsyncClient, team: Team) -> str:
    body = {"key": "eng", "name": "Ingeniería"}
    await client.post(f"{API}/spaces", headers=team.instance.headers, json=body)
    return f"{API}/spaces/eng/ui-elements"


async def add(client: AsyncClient, team: Team, **changes: Any) -> dict[str, Any]:
    """A published element."""
    i = team.instance.headers
    r = await client.post(f"{API}/spaces/eng/ui-elements", headers=i, json=BUTTON | changes)
    assert r.status_code == 201 and r.json()["missing"] == [], r.text
    node: dict[str, Any] = r.json()["node"]
    r = await client.post(f"{API}/nodes/{node['id']}/publish", headers=i, json={})
    assert r.status_code == 201, r.text
    return node


async def test_an_element_without_its_parts_is_not_published(
    client: AsyncClient, team: Team, eng: str
) -> None:
    i = team.instance.headers
    r = await client.post(eng, headers=i, json={"title": "Modal", "category": "containers"})
    assert r.json()["missing"] == ["description", "preview", "code"]
    page = f"{API}/nodes/{r.json()['node']['id']}"
    meta = METADATA | {"doc_type": "ui-element"}
    await client.put(f"{page}/draft", headers=i, json={"content_md": "Nada", "metadata": meta})
    r = await client.post(f"{page}/publish", headers=i, json={})
    assert r.status_code == 422 and r.json()["type"].endswith("/ui_element_incomplete")
    assert [e["field"] for e in r.json()["errors"]] == ["preview", "code"]
    for body, word in (
        ({"preview": "<script>fetch('/x')</script>"}, "network"),
        ({"category": "buttons"}, "category"),
    ):
        r = await client.patch(f"{page}/ui-element", headers=i, json=body)
        assert r.status_code == 422 and word in r.text
    meta = METADATA | {"doc_type": "ui-element", "ui_category": "buttons"}
    await client.put(f"{page}/draft", headers=i, json={"metadata": meta})
    r = await client.post(f"{page}/publish", headers=i, json={})
    assert "ui_category" in r.text


async def test_only_who_can_write_adds_elements(client: AsyncClient, team: Team, eng: str) -> None:
    r = await client.post(eng, headers=team.viewer.headers, json=BUTTON)
    assert r.status_code == 403, r.text
    page = (await add(client, team))["id"]
    r = await client.patch(
        f"{API}/nodes/{page}/ui-element", headers=team.viewer.headers, json={"use": ["x"]}
    )
    assert r.status_code == 403
