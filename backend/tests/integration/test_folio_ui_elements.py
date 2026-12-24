"""The catalog of UI elements (RAD-193, ADR 0068): writing, publishing and finding them."""

from typing import Any

import pytest
from httpx import AsyncClient

from tests.conftest import Team
from tests.integration.folio_helpers import API, METADATA, agent_can_write
from tests.mcp.conftest import error_text, folio_mcp, payload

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


async def names(client: AsyncClient, team: Team, **params: Any) -> list[str]:
    r = await client.get(f"{API}/ui-elements", headers=team.viewer.headers, params=params)
    assert r.status_code == 200, r.text
    return [e["node"]["title"] for e in r.json()["items"]]


async def test_an_element_shows_when_it_is_published(
    client: AsyncClient, team: Team, eng: str
) -> None:
    i = team.instance.headers
    r = await client.post(eng, headers=i, json=BUTTON)
    page = r.json()["node"]["id"]
    assert await names(client, team) == []
    assert (await client.get(f"{API}/ui-elements/button", headers=i)).status_code == 404
    await client.post(f"{API}/nodes/{page}/publish", headers=i, json={})
    r = await client.get(f"{API}/ui-elements/button", headers=team.viewer.headers)
    e = r.json()
    assert (e["category"], e["states"], e["space"], e["version"]) == (
        "actions",
        ["hover"],
        "eng",
        1,
    )
    assert e["code"] == [{"language": "tsx", "code": "<Button>Save</Button>"}]
    assert e["preview"]["code"] == PREVIEW and e["tokens"] == BUTTON["tokens"]
    assert e["notes"] is None
    # It is a page like any other: search finds it and the space has it in its UI section.
    r = await client.get(f"{API}/spaces/eng/overview", headers=i)
    assert {s["key"]: s["count"] for s in r.json()["sections"]}["ui"] == 1


async def test_finds_elements_by_space_category_and_words(
    client: AsyncClient, team: Team, eng: str
) -> None:
    await add(client, team)
    await add(client, team, title="Tarjeta de sesión", category="containers", tokens=[])
    await add(client, team, title="Cosa", category=None)
    # By category, in the order of a screen's parts; the ones without one go last.
    assert await names(client, team) == ["Button", "Tarjeta de sesión", "Cosa"]
    assert await names(client, team, category="containers") == ["Tarjeta de sesión"]
    assert await names(client, team, category="other") == ["Cosa"]
    assert await names(client, team, q="SESION") == ["Tarjeta de sesión"]
    assert await names(client, team, q="accentfill") == ["Button", "Cosa"]
    assert await names(client, team, space="nope") == []
    r = await client.get(f"{API}/ui-elements?category=forms", headers=team.viewer.headers)
    assert r.json()["total"] == 0  # and the counts still say where there are some
    assert {c["value"]: c["count"] for c in r.json()["categories"]} == {
        "actions": 1,
        "containers": 1,
        "other": 1,
    }


async def test_two_elements_with_one_name_ask_which(
    client: AsyncClient, team: Team, eng: str
) -> None:
    first = await add(client, team)
    await add(client, team, title="Button!")
    r = await client.get(f"{API}/ui-elements/button", headers=team.viewer.headers)
    assert r.status_code == 409 and "in eng" in r.json()["detail"]
    r = await client.get(f"{API}/ui-elements/{first['id']}", headers=team.viewer.headers)
    assert r.json()["node"]["title"] == "Button"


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


async def test_changes_one_section_and_keeps_the_page(
    client: AsyncClient, team: Team, eng: str
) -> None:
    i = team.instance.headers
    page = f"{API}/nodes/{(await add(client, team))['id']}"
    r = await client.patch(
        f"{page}/ui-element", headers=i, json={"avoid": ["Two together"], "title": "Main button"}
    )
    assert r.status_code == 200 and r.json()["missing"] == []
    await client.post(f"{page}/publish", headers=i, json={})
    e = (await client.get(f"{API}/ui-elements/main-button", headers=i)).json()
    assert e["avoid"] == ["Two together"] and e["use"] == BUTTON["use"] and e["version"] == 2
    assert e["description"] == BUTTON["description"] and e["category"] == "actions"
    # Another kind of page has no sections to change.
    other = {"space": "eng", "kind": "page", "title": "Guía"}
    guide = (await client.post(f"{API}/nodes", headers=i, json=other)).json()["id"]
    r = await client.patch(f"{API}/nodes/{guide}/ui-element", headers=i, json={"use": ["x"]})
    assert r.status_code == 422 and r.json()["type"].endswith("/not_ui_element")


async def test_only_who_can_write_adds_elements(client: AsyncClient, team: Team, eng: str) -> None:
    for url, body in ((eng, BUTTON), (f"{eng}/starter", {"language": "es"})):
        r = await client.post(url, headers=team.viewer.headers, json=body)
        assert r.status_code == 403, r.text
    page = (await add(client, team))["id"]
    r = await client.patch(
        f"{API}/nodes/{page}/ui-element", headers=team.viewer.headers, json={"use": ["x"]}
    )
    assert r.status_code == 403


async def test_a_restricted_element_shows_only_to_its_people(
    client: AsyncClient, team: Team, eng: str
) -> None:
    page = (await add(client, team))["id"]
    await add(client, team, title="Card", category="containers")
    only = {"view": [{"grantee_type": "user", "grantee": "fernando"}]}
    r = await client.put(
        f"{API}/nodes/{page}/restrictions", headers=team.instance.headers, json=only
    )
    assert r.status_code == 200, r.text
    assert await names(client, team) == ["Card"]
    for ref in ("button", page):
        r = await client.get(f"{API}/ui-elements/{ref}", headers=team.viewer.headers)
        assert r.status_code == 404, ref
    r = await client.get(f"{API}/ui-elements/{page}", headers=team.instance.headers)
    assert r.json()["node"]["title"] == "Button"


async def test_starts_with_radicles_own_elements(client: AsyncClient, team: Team, eng: str) -> None:
    i = team.instance.headers
    r = await client.post(f"{eng}/starter", headers=i, json={"language": "es"})
    assert r.status_code == 201 and len(r.json()) == 8, r.text
    assert (await names(client, team))[:3] == ["Botón", "Tarjeta", "Campo de texto"]
    e = (await client.get(f"{API}/ui-elements/boton", headers=i)).json()
    assert e["states"] == ["hover", "focus", "disabled"] and len(e["variants"]) == 4
    r = await client.post(f"{eng}/starter", headers=i, json={"language": "es"})
    assert r.json() == []  # each one once


async def test_an_agent_reads_the_catalog_and_proposes_an_element(
    client: AsyncClient, team: Team, eng: str
) -> None:
    await add(client, team)
    await agent_can_write(client, team, "eng")
    async with folio_mcp(client, team.agent) as folio:
        listed = payload(await folio.call_tool("get_ui_catalog", {"category": "actions"}))
        assert [e["name"] for e in listed["elements"]] == ["Button"]
        assert "note" in payload(await folio.call_tool("get_ui_catalog", {"q": "nothing"}))
        button = payload(await folio.call_tool("get_ui_element", {"name": "button"}))
        assert button["code"][0]["code"] == "<Button>Save</Button>" and "preview" not in button
        shown = {"name": "button", "space": "eng", "preview": True}
        assert payload(await folio.call_tool("get_ui_element", shown))["preview"] == PREVIEW
        assert "get_ui_catalog" in error_text(
            await folio.call_tool("get_ui_element", {"name": "x"})
        )

        new = {k: v for k, v in BUTTON.items() if k != "code"} | {"title": "Chip"}
        saved = payload(await folio.call_tool("save_ui_element", {"space": "eng"} | new))
        assert saved["missing"] == ["owner", "code"]  # a page belongs to a person
        done = {"id": saved["id"], "code": "<Chip />", "owner": "fernando"}
        assert payload(await folio.call_tool("save_ui_element", done))["missing"] == []
        assert "one of them" in error_text(await folio.call_tool("save_ui_element", {}))
        bad = {"id": saved["id"], "preview": "<img src='https://x.test/a.png'>"}
        assert "won't load" in error_text(await folio.call_tool("save_ui_element", bad))
        sent = payload(
            await folio.call_tool(
                "submit_for_publication", {"id": saved["id"], "change_note": "New"}
            )
        )
        assert sent["status"] == "pending"
    assert await names(client, team) == ["Button"]  # a person approves it first
