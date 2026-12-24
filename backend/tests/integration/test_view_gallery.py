"""The UI kit with the data of a project (RAD-202): what each block draws, what it falls back
to, the tool and the prompt of each one, and who can open it."""

from typing import Any

from httpx import AsyncClient

from radicle.docket.core import mcp_catalog
from radicle.docket.services import view_gallery
from radicle.platform.services import view_blocks
from tests.conftest import Actor, Team, bearer_for_new_human, new_ticket, patch_ticket
from tests.integration.test_custom_views import work as work  # the fixture
from tests.integration.test_flow_runs import publish_flow

API = "/api/v1"
CHECKLIST = "Do it:\n\n- [x] Plan\n- [ ] Build\n- [ ] Test"


async def kit(client: AsyncClient, who: Actor, **params: str) -> dict[str, dict[str, Any]]:
    r = await client.get(f"{API}/projects/PA/view-blocks", headers=who.headers, params=params)
    assert r.status_code == 200, r.text
    body = r.json()
    assert body["project"] == "PA" and body["groups"] == list(view_blocks.GROUPS)
    return {b["id"]: b for b in body["items"]}


async def test_every_block_comes_with_the_projects_data(client: AsyncClient, work: Team) -> None:
    for n in range(4):
        await new_ticket(client, work.member, title=f"Of V1 {n}", milestone="V1")
    r = await client.patch(
        f"{API}/projects/PA/milestones/V1",
        headers=work.admin.headers,
        json={"target_date": "2026-12-31"},
    )
    assert r.status_code == 200, r.text
    await publish_flow(client, work)
    await patch_ticket(client, work.member, "PA-6", description_md="Do it")
    r = await patch_ticket(client, work.member, "PA-6", description_md=CHECKLIST)
    assert r.status_code == 200, r.text

    repo = {"name": "shop", "url": "https://github.com/monica/shop"}
    await client.post(f"{API}/projects/PA/repos", headers=work.admin.headers, json=repo)
    told = {"branches": [{"branch": "feat/build", "title": "Build it"}]}
    r = await client.put(f"{API}/tickets/PA-6/branches", headers=work.member.headers, json=told)
    assert r.status_code == 200, r.text

    blocks = await kit(client, work.member)
    assert list(blocks) == list(view_blocks.IDS)
    # Docs fills that one, with the visuals of its pages: test_folio_visual_search.py
    assert [i for i, b in blocks.items() if not b["live"]] == ["visuals"]
    for i, b in blocks.items():
        assert b["example"]["type"] == i and b["schema"]["properties"]["type"]["const"] == i
        view_blocks.validate(b["example"])

    data = {i: b["example"] for i, b in blocks.items()}
    assert [i["value"] for i in data["tiles"]["items"]] == [2, 1, "50%", "2 h"]
    assert data["note"] == {
        "type": "note",
        "tone": "warn",
        "text": "ProyectoA closed 2 tickets in the last 7 days. 1 late.",
    }
    assert data["timeline"]["items"] == [{"date": "Dec 31", "title": "V1", "status": "in_progress"}]
    assert data["stepper"]["title"] == "PA-6 · Of V1 0"
    assert [s["status"] for s in data["stepper"]["steps"]] == ["done", "current", "next"]
    (backend,) = data["tree"]["root"]["children"]
    assert data["tree"]["root"]["label"] == "V1" and backend["label"] == "Backend"
    assert [c["label"] for c in backend["children"]][2:] == ["Of V1 2", "1 more ticket"]
    assert data["diff"]["before"]["text"] == "Do it" and data["diff"]["after"]["text"] == CHECKLIST
    assert data["pipeline"]["input"] == "A ticket" and data["pipeline"]["steps"]
    assert data["waves"]["title"] == "PA · V1"
    assert data["confirm"]["action"] == "save_view"
    assert data["branches"]["bases"][0]["rows"][0]["key"] == "PA-6"
    assert blocks["branches"]["tool"] == "list_branches"

    assert "V1" in blocks["waves"]["prompt"] and "PA-6" in blocks["stepper"]["prompt"]
    assert data["pipeline"]["title"] in blocks["pipeline"]["prompt"]
    assert blocks["note"]["prompt"] == (
        "Sum up in a note how ProyectoA (PA) is doing this week. "
        "Use compose_view from Radicle with the note block."
    )
    assert all(b["tool"] in b["prompt"] for b in blocks.values())


async def test_a_new_project_shows_the_examples(client: AsyncClient, team: Team) -> None:
    blocks = await kit(client, team.viewer, lang="es")
    examples = {b["id"]: b["example"] for b in view_blocks.catalog(lang="es")}
    empty = {i for i, b in blocks.items() if not b["live"]}
    assert {"barlist", "timeline", "stepper", "tree", "diff", "pipeline", "waves"} <= empty
    assert all(blocks[i]["example"] == examples[i] for i in empty)
    assert blocks["note"]["example"] == {
        "type": "note",
        "tone": "ok",
        "text": "ProyectoA cerró 0 tickets en 7 días. Nada va tarde.",
    }
    assert "el milestone actual" in blocks["waves"]["prompt"]
    assert all("ProyectoA" in b["prompt"] for b in blocks.values())


async def test_one_group_or_one_block(client: AsyncClient, team: Team) -> None:
    assert list(await kit(client, team.member, group="charts")) == ["bars", "line", "barlist"]
    assert list(await kit(client, team.member, block="note")) == ["note"]
    r = await client.get(
        f"{API}/projects/PA/view-blocks", headers=team.member.headers, params={"block": "map"}
    )
    assert r.status_code == 422 and "Unknown block 'map'. Blocks: tiles" in r.json()["detail"]


async def test_only_who_sees_the_project(client: AsyncClient, team: Team) -> None:
    out = await bearer_for_new_human(client, team.instance, "fuera")
    r = await client.get(f"{API}/projects/PA/view-blocks", headers=out.headers)
    assert r.status_code == 404
    client.cookies.clear()
    assert (await client.get(f"{API}/projects/PA/view-blocks")).status_code == 401


def test_each_block_names_a_tool_that_exists() -> None:
    known = {t for group in mcp_catalog.GROUPS.values() for t in group}
    assert {view_gallery.COMPOSE, *view_gallery.TOOLS.values()} <= known
    assert set(view_gallery.TOOLS) <= set(view_blocks.IDS)
