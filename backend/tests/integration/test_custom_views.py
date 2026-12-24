"""Views put together with the blocks of the UI kit (RAD-178, ADR 0075): what each block works
out, what is not a block, and who sees what of a saved one."""

import io
import json
import zipfile
from datetime import UTC, datetime, timedelta
from typing import Any

import pytest
from httpx import AsyncClient, Response
from sqlalchemy import select, update
from sqlalchemy.ext.asyncio import AsyncSession

from radicle.docket.db.models import CustomView, Ticket
from radicle.docket.services import bundle_format
from tests.conftest import Actor, Team, make_project, new_ticket, patch_ticket
from tests.integration.test_milestone_recap import finish

API = "/api/v1"
NOW = datetime.now(UTC)
TODAY = NOW.date()
LATE = "category != done AND due < startOfDay()"
PROGRESS: list[dict[str, Any]] = [
    {"type": "tiles", "metrics": ["closed", "late", "on_time", "hours"]},
    {"type": "bars", "split": "kind"},
    {"type": "barlist"},
    {"type": "list", "query": LATE, "title": "Late"},
    {"type": "note", "text": "Only of this week", "only": "week"},
]


async def compose(client: AsyncClient, who: Actor, *blocks: Any, **more: Any) -> Response:
    body = {"title": "My progress", "blocks": list(blocks)} | more
    return await client.post(f"{API}/views/compose", headers=who.headers, json=body)


async def drawn(client: AsyncClient, who: Actor, *blocks: Any, **more: Any) -> list[dict[str, Any]]:
    r = await compose(client, who, *blocks, **more)
    assert r.status_code == 200, r.text
    return list(r.json()["blocks"])


async def save(client: AsyncClient, who: Actor, **more: Any) -> dict[str, Any]:
    body = {"title": "My progress", "blocks": PROGRESS} | more
    r = await client.post(f"{API}/views", headers=who.headers, json=body)
    assert r.status_code == 201, r.text
    return dict(r.json())


@pytest.fixture
async def work(client: AsyncClient, board: Team, db: AsyncSession) -> Team:
    """PA-1 and PA-2 closed this week by a person and an agent, the second one late; PA-3
    closed two weeks ago; PA-4 open and three days late; PA-5 open."""
    due = {1: 0, 2: -4, 4: -3}
    who = {1: "luis", 2: board.agent.handle, 3: "luis", 4: "luis"}
    for n in range(1, 6):
        fields: dict[str, Any] = {"title": f"Ticket {n}", "assignee": who.get(n)}
        if n in due:
            fields["due_date"] = (TODAY + timedelta(days=due[n])).isoformat()
        await new_ticket(client, board.member, **fields)
    for n in (1, 2, 3):
        await finish(client, board, f"PA-{n}")
    ago = {1: 0, 2: 1, 3: 14}
    for n, days in ago.items():
        when = NOW - timedelta(days=days)
        await db.execute(update(Ticket).where(Ticket.number == n).values(resolved_at=when))
    for key, minutes in (("PA-1", 90), ("PA-4", 30)):
        r = await client.post(
            f"{API}/tickets/{key}/worklogs", headers=board.member.headers, json={"minutes": minutes}
        )
        assert r.status_code == 201, r.text
    await db.commit()
    return board


async def test_a_week_and_a_month(client: AsyncClient, work: Team) -> None:
    r = await compose(client, work.member, *PROGRESS)
    assert r.status_code == 200, r.text
    view = r.json()
    tiles, bars, who, late, note = view["blocks"]
    assert [(i["label"], i["value"]) for i in tiles["items"]] == [
        ("Closed", 2),
        ("Late", 1),
        ("On time", "50%"),
        ("Hours", "2 h"),
    ]
    assert tiles["items"][0]["delta"] == "+2 vs the week before"
    assert tiles["items"][1]["hint"] == "1 is yours"
    assert len(bars["x"]) == 7 and bars["stacked"]
    assert {s["name"]: sum(s["values"]) for s in bars["series"]} == {"Agents": 1, "People": 1}
    assert [i["value"] for i in who["items"]] == [1, 1]
    assert [(t["key"], t["note"]) for t in late["tickets"]] == [("PA-4", "3 days late")]
    assert note["text"] == "Only of this week"
    assert view["spec"][1] == {"type": "bars", "split": "kind"}  # without the defaults

    view = (await compose(client, work.member, *PROGRESS, range="month")).json()
    assert len(view["blocks"]) == 4  # the note is only of the week
    assert view["blocks"][0]["items"][0]["value"] == 3 and len(view["blocks"][1]["x"]) == 4


async def test_every_block_with_figures(client: AsyncClient, work: Team) -> None:
    table, line, areas, tags, waves, tabs = await drawn(
        client,
        work.member,
        {"type": "table", "columns": ["closed", "hours", "late"], "sort": "hours"},
        {"type": "line", "last": 4, "goal": 3},
        {"type": "barlist", "by": "area", "metric": "open", "query": "key != PA-5"},
        {"type": "bars", "metric": "created", "split": "priority"},
        {"type": "waves", "project": "PA", "milestone": "V1"},
        {
            "type": "tabs",
            "tabs": [
                {"label": "A", "blocks": [{"type": "tiles", "metrics": ["open"]}]},
                {"label": "B", "blocks": [{"type": "note", "text": "Never", "only": "month"}]},
            ],
        },
    )
    assert [r["closed"] for r in table["rows"]] == [1, 1]
    assert table["rows"][0]["hours"] == 2 and table["sort"] == "hours"
    assert line["goal"] == 3 and line["series"][0]["values"] == [0, 1, 0, 2]
    assert areas["items"] == [{"label": "Backend", "value": 1}]
    assert tags["series"][0]["name"] == "Medium" and sum(tags["series"][0]["values"]) == 5
    assert waves == {"type": "note", "tone": "info", "text": "This milestone has no tickets yet."}
    assert [t["label"] for t in tabs["tabs"]] == ["A"]


async def test_in_spanish_with_a_scope(client: AsyncClient, work: Team) -> None:
    body = {"title": "Mi avance", "blocks": PROGRESS[:2], "query": "assignee = currentUser()"}
    r = await client.post(f"{API}/views/compose?lang=es", headers=work.member.headers, json=body)
    view = r.json()
    assert view["subtitle"].startswith("Del ") and " al " in view["subtitle"]
    assert [i["label"] for i in view["blocks"][0]["items"]][:2] == ["Cerrados", "Atrasados"]
    assert view["blocks"][0]["items"][0]["value"] == 1
    assert view["blocks"][1]["title"] == "Cerrados por día"
    assert [s["name"] for s in view["blocks"][1]["series"]] == ["Personas"]


@pytest.mark.parametrize(
    ("block", "field", "says"),
    [
        ({"type": "gauge"}, "blocks.0", "there is no block 'gauge'. Blocks: tiles, bars, line"),
        ({"metrics": ["closed"]}, "blocks.0", "say which block it is in `type`"),
        ({"type": "bars", "color": "red"}, "blocks.0.color", "bars takes only, title, metric"),
        (
            {"type": "barlist", "items": [{"label": "Ana", "value": 3}]},
            "blocks.0.items",
            "not the numbers",
        ),
        ({"type": "tiles", "metrics": ["speed"]}, "blocks.0.metrics.0", "'closed', 'created'"),
        ({"type": "confirm", "ask": "?", "action": "x"}, "blocks.0", "only works in the chat"),
        ({"type": "list", "query": "due <"}, "blocks.0.query", "blocks.0.query: "),
        ({"type": "waves", "project": "PA", "milestone": "V9"}, "blocks.0.milestone", "'V9'"),
        ({"type": "waves", "project": "NO", "milestone": "V1"}, "blocks.0.milestone", "NO"),
    ],
)
async def test_what_is_not_a_block(
    client: AsyncClient, board: Team, block: dict[str, Any], field: str, says: str
) -> None:
    r = await compose(client, board.member, block)
    assert r.status_code == 422, r.text
    assert says in r.json()["detail"] and r.json()["errors"][0]["field"] == field


async def test_the_rest_of_a_view_is_checked_too(client: AsyncClient, board: Team) -> None:
    note = {"type": "note", "text": "Hi"}
    for wrong, says in (
        ({"title": "  "}, "Give the view a title"),
        ({"query": "nope = 1"}, "query: "),
        ({"description": "x" * 501}, "under 500 characters"),
    ):
        r = await compose(client, board.member, note, **wrong)
        assert r.status_code == 422 and says in r.json()["detail"], r.text
    assert (await compose(client, board.member)).status_code == 422
    r = await client.get(f"{API}/view-specs", headers=board.member.headers)
    found = {s["id"]: s for s in r.json()["items"]}
    assert "confirm" not in found and "metrics" in found["tiles"]["schema"]["properties"]


async def test_save_open_change_and_delete(client: AsyncClient, work: Team) -> None:
    h = work.member.headers
    saved = await save(client, work.member, description="For Mondays")
    url = f"{API}/views/{saved['view']['id']}"
    assert saved["view"]["mine"] and saved["view"]["block_types"][:2] == ["tiles", "bars"]
    month = (await client.get(f"{url}?range=month&lang=es", headers=h)).json()
    assert month["range"] == "month" and month["view"]["range"] == "week"
    assert month["blocks"][0]["items"][0]["value"] == 3

    r = await client.patch(url, headers=h, json={"range": "month", "blocks": PROGRESS[:1]})
    assert r.json()["range"] == "month" and len(r.json()["blocks"]) == 1
    assert r.json()["description"] == "For Mondays"
    r = await client.patch(url, headers=h, json={"query": "type = bug"})
    assert r.json()["blocks"][0]["items"][0]["value"] == 0
    r = await client.patch(url, headers=h, json={"query": None, "title": "Ours"})
    assert r.json()["query"] is None and r.json()["blocks"][0]["items"][0]["value"] == 3
    r = await client.patch(url, headers=h, json={"blocks": [{"type": "gauge"}]})
    assert r.status_code == 422
    listed = (await client.get(f"{API}/views", headers=h)).json()["items"]
    assert [v["title"] for v in listed] == ["Ours"]
    assert (await client.delete(url, headers=h)).status_code == 204
    assert (await client.get(url, headers=h)).status_code == 404


async def test_it_keeps_what_to_ask_and_never_the_numbers(
    client: AsyncClient, work: Team, db: AsyncSession
) -> None:
    await save(client, work.member)
    view = (await db.scalars(select(CustomView))).one()
    assert view.blocks[0] == {"type": "tiles", "metrics": ["closed", "late", "on_time", "hours"]}
    assert "tickets" not in str(view.blocks)


async def test_each_person_sees_their_own_data(client: AsyncClient, work: Team) -> None:
    h = work.member.headers
    view = (await save(client, work.member))["view"]
    url = f"{API}/views/{view['id']}"
    for who in (work.viewer, work.outsider):
        assert (await client.get(url, headers=who.headers)).status_code == 404

    body = {"projects": ["PA"], "people": [work.outsider.handle]}
    r = await client.put(f"{url}/shares", headers=h, json=body)
    assert [(s["kind"], s["name"]) for s in r.json()["shared_with"]] == [
        ("project", "PA"),
        ("user", work.outsider.handle),
    ]
    seen = (await client.get(url, headers=work.viewer.headers)).json()
    assert seen["blocks"][0]["items"][0]["value"] == 2
    assert not seen["view"]["mine"] and seen["view"]["shared_with"] == []
    # Someone outside the project opens it and finds nothing of it, not even in a total.
    seen = (await client.get(url, headers=work.outsider.headers)).json()
    assert seen["blocks"][0]["items"][0]["value"] == 0 and seen["blocks"][3]["tickets"] == []
    assert "Ticket" not in str(seen["blocks"])

    for call in (
        client.patch(url, headers=work.viewer.headers, json={"title": "Mine"}),
        client.delete(url, headers=work.viewer.headers),
        client.put(f"{url}/shares", headers=work.viewer.headers, json={}),
    ):
        r = await call
        assert r.status_code == 403 and "Save a copy" in r.json()["detail"]
    r = await client.post(f"{url}/copy", headers=work.viewer.headers)
    assert r.status_code == 201 and r.json()["mine"] and r.json()["shared_with"] == []

    r = await client.put(f"{url}/shares", headers=h, json={"people": [work.outsider.handle]})
    assert [s["name"] for s in r.json()["shared_with"]] == [work.outsider.handle]
    assert (await client.get(url, headers=work.viewer.headers)).status_code == 404
    r = await client.put(f"{url}/shares", headers=h, json={"people": ["nobody-here"]})
    assert r.status_code == 404


async def test_a_block_someone_cannot_see_says_so(client: AsyncClient, work: Team) -> None:
    await make_project(client, work.instance, "PZ")
    r = await client.post(
        f"{API}/projects/PZ/milestones", headers=work.instance.headers, json={"name": "Secret"}
    )
    assert r.status_code == 201, r.text
    blocks = [
        {"type": "waves", "project": "PZ", "milestone": "Secret"},
        {"type": "tiles", "metrics": ["open"]},
    ]
    view = (await save(client, work.instance, blocks=blocks))["view"]
    url = f"{API}/views/{view['id']}"
    r = await client.put(f"{url}/shares", headers=work.instance.headers, json={"projects": ["PA"]})
    assert r.status_code == 200, r.text
    seen = (await client.get(url, headers=work.viewer.headers)).json()["blocks"]
    assert seen[0]["text"] == "This block uses something you can't see."
    assert seen[1]["items"][0]["value"] == 2


async def test_a_ticket_with_a_security_level_never_counts(client: AsyncClient, work: Team) -> None:
    r = await client.post(
        f"{API}/projects/PA/security-levels", headers=work.admin.headers, json={"name": "Legal"}
    )
    assert r.status_code == 201, r.text
    r = await patch_ticket(client, work.admin, "PA-4", security_level="Legal")
    assert r.status_code == 200, r.text
    tiles, late = await drawn(client, work.viewer, PROGRESS[0], PROGRESS[3])
    assert tiles["items"][1]["value"] == 0 and late["tickets"] == []


async def test_a_view_goes_to_another_radicle(client: AsyncClient, work: Team) -> None:
    h = work.member.headers
    view = (await save(client, work.member, title="Mi avance: ¡ya!", query="project = PA"))["view"]
    url = f"{API}/views/{view['id']}"
    assert (await client.get(f"{url}/bundle", headers=work.outsider.headers)).status_code == 404
    r = await client.get(f"{url}/bundle", headers=h)
    assert r.status_code == 200 and 'filename="mi-avance-ya.radicle"' in str(r.headers)
    with zipfile.ZipFile(io.BytesIO(r.content)) as z:
        carried = json.loads(z.read("view/view.json"))
        assert z.namelist() == ["manifest.json", "view/view.json"]
    assert carried["blocks"] == PROGRESS and "tickets" not in json.dumps(carried["blocks"])

    async def send(verb: str, who: Actor, data: bytes) -> Response:
        files = {"file": ("view.radicle", data)}
        return await client.post(f"{API}/bundles/{verb}", headers=who.headers, files=files)

    same = (await send("import", work.member, r.content)).json()
    assert [i["action"] for i in same["items"]] == ["unchanged"]
    plan = (await send("preview", work.outsider, r.content)).json()
    assert plan["kind"] == "view" and plan["items"][0]["action"] == "create"
    mine = f"{API}/views"
    assert (await client.get(mine, headers=work.outsider.headers)).json()["items"] == []
    # A project that isn't theirs doesn't stop it: the view is saved and shows nothing yet.
    done = (await send("import", work.outsider, r.content)).json()
    opened = await client.get(f"{mine}/{done['items'][0]['ref']}", headers=work.outsider.headers)
    assert opened.json()["view"]["mine"] and opened.json()["blocks"][0]["items"][0]["value"] == 0

    for wrong in ({"title": "X"}, carried | {"range": "year"}, carried | {"owner": "ana"}):
        meta = bundle_format.manifest("view", "X", None, [{"kind": "view", "ref": "x"}])
        data = bundle_format.pack(meta, [("view/view.json", json.dumps(wrong))])
        assert (await send("import", work.member, data)).status_code == 422
