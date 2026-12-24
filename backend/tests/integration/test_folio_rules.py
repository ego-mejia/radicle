"""RAD-191 (ADR 0070): the team's rules, from a closed bug to an approved page."""

from typing import Any

import pytest
from httpx import AsyncClient

from tests.conftest import Actor, Team, new_ticket
from tests.integration.folio_helpers import API, METADATA, agent_can_write
from tests.mcp.conftest import McpFor, error_text, folio_mcp, payload
from tests.mcp.conftest import mcp_for as mcp_for

RULE = {
    "title": "The theme is lost when you change section",
    "rule": "When you touch the theme, test day and night in Docs and Tickets.",
    "why": "Each section kept its own copy.",
    "check": "An end-to-end test that changes to day and reopens the app.",
    "tickets": ["PA-1: the menu kept a copy", "PA-2"],
    "project": "PA",
}


@pytest.fixture
async def eng(client: AsyncClient, board: Team) -> str:
    body = {"key": "eng", "name": "Ingeniería"}
    await client.post(f"{API}/spaces", headers=board.instance.headers, json=body)
    for title in ("Night goes back to day", "Day is not saved"):
        await new_ticket(client, board.member, title=title, type="bug")
    return f"{API}/spaces/eng/rules"


async def publish(client: AsyncClient, board: Team, **changes: Any) -> str:
    i = board.instance.headers
    r = await client.post(f"{API}/spaces/eng/rules", headers=i, json=RULE | changes)
    assert r.status_code == 201 and r.json()["missing"] == [], r.text
    page = str(r.json()["node"]["id"])
    r = await client.post(f"{API}/nodes/{page}/publish", headers=i, json={})
    assert r.status_code == 201, r.text
    return page


async def listed(client: AsyncClient, actor: Actor, **params: Any) -> dict[str, Any]:
    r = await client.get(f"{API}/rules", headers=actor.headers, params=params)
    assert r.status_code == 200, r.text
    found: dict[str, Any] = r.json()
    return found


async def test_a_rule_shows_when_it_is_published(
    client: AsyncClient, board: Team, eng: str
) -> None:
    await client.post(eng, headers=board.instance.headers, json=RULE)
    assert await listed(client, board.viewer) == {"items": [], "waiting": []}
    await publish(client, board)
    await publish(client, board, title="Twice too", tickets=["PA-1", "PA-2"])
    await publish(client, board, title="A habit of ours", tickets=[], project=None)
    rules = (await listed(client, board.viewer))["items"]
    assert [r["title"] for r in rules] == [RULE["title"], "Twice too", "A habit of ours"]
    first = rules[0]
    assert (first["rule"], first["why"], first["check"]) == (
        RULE["rule"],
        RULE["why"],
        RULE["check"],
    )
    assert first["cases"] == [
        {
            "key": "PA-1",
            "what": "the menu kept a copy",
            "title": "Night goes back to day",
            "status": "Reported",
        },
        {"key": "PA-2", "what": "", "title": "Day is not saved", "status": "Reported"},
    ]
    assert (first["project"], first["space"], first["submission_id"]) == ("PA", "eng", None)
    assert len((await listed(client, board.viewer, project="pa"))["items"]) == 2
    assert len((await listed(client, board.viewer, q="HABIT"))["items"]) == 1
    # It is a page like any other: its tickets link to it, and the space lists it.
    r = await client.get(f"{API}/links?ticket=PA-1", headers=board.viewer.headers)
    assert r.status_code == 200 and RULE["title"] in r.text, r.text
    r = await client.get(f"{API}/spaces/eng/overview", headers=board.viewer.headers)
    assert {s["key"]: s["count"] for s in r.json()["sections"]}["guides"] == 3


async def test_a_rule_without_its_parts_is_not_published(
    client: AsyncClient, board: Team, eng: str
) -> None:
    i = board.instance.headers
    r = await client.post(eng, headers=i, json={"title": "Half", "rule": "Test it."})
    assert r.json()["missing"] == ["description", "why", "check"]
    page = f"{API}/nodes/{r.json()['node']['id']}"
    r = await client.put(
        f"{page}/draft", headers=i, json={"metadata": METADATA | {"doc_type": "rule"}}
    )
    r = await client.post(f"{page}/publish", headers=i, json={})
    assert r.status_code == 422 and r.json()["type"].endswith("/rule_incomplete"), r.text
    assert [e["field"] for e in r.json()["errors"]] == ["why", "check"]
    for tickets, word in ((["PA-99: x"], "PA-99 not found"), (["the menu"], "Start each ticket")):
        r = await client.patch(f"{page}/rule", headers=i, json={"tickets": tickets})
        assert r.status_code == 422 and word in r.json()["detail"], r.text


async def test_adds_a_case_and_keeps_the_rest(client: AsyncClient, board: Team, eng: str) -> None:
    i = board.instance.headers
    page = await publish(client, board, tickets=["PA-1: the menu kept a copy"])
    r = await client.patch(
        f"{API}/nodes/{page}/rule",
        headers=i,
        json={"tickets": ["PA-1: the menu kept a copy", "PA-2: again"], "title": "The theme"},
    )
    assert r.status_code == 200 and r.json()["missing"] == [], r.text
    await client.post(f"{API}/nodes/{page}/publish", headers=i, json={})
    [rule] = (await listed(client, board.viewer))["items"]
    assert (rule["title"], len(rule["cases"]), rule["why"]) == ("The theme", 2, RULE["why"])
    guide = {"space": "eng", "kind": "page", "title": "Guía"}
    other = (await client.post(f"{API}/nodes", headers=i, json=guide)).json()["id"]
    r = await client.patch(f"{API}/nodes/{other}/rule", headers=i, json={"why": "x"})
    assert r.status_code == 422 and r.json()["type"].endswith("/not_a_rule")
    for call, url in ((client.post, eng), (client.patch, f"{API}/nodes/{page}/rule")):
        r = await call(url, headers=board.viewer.headers, json=RULE)
        assert r.status_code == 403, r.text


async def test_who_sees_a_rule_and_its_tickets(client: AsyncClient, board: Team, eng: str) -> None:
    page = await publish(client, board)
    # Reads Docs and is not in the project: the rule, without the titles of its tickets.
    [rule] = (await listed(client, board.outsider))["items"]
    assert [(c["key"], c["title"]) for c in rule["cases"]] == [("PA-1", None), ("PA-2", None)]
    only = {"view": [{"grantee_type": "user", "grantee": "fernando"}]}
    r = await client.put(
        f"{API}/nodes/{page}/restrictions", headers=board.instance.headers, json=only
    )
    assert r.status_code == 200, r.text
    assert (await listed(client, board.viewer))["items"] == []


async def test_an_agent_finds_a_pattern_and_a_person_decides(
    client: AsyncClient, board: Team, eng: str, mcp_for: McpFor
) -> None:
    await agent_can_write(client, board, "eng")
    async with mcp_for(board.agent) as tickets:
        found = payload(await tickets.call_tool("list_fixes", {"project": "PA"}))
        assert [f["key"] for f in found["items"]] == ["PA-2", "PA-1"]
        assert "comments" not in found["items"][0], "what is empty is left out"
    async with folio_mcp(client, board.agent) as docs:
        assert payload(await docs.call_tool("list_rules")) == {"rules": [], "waiting": []}
        new = {k: v for k, v in RULE.items() if k != "title"}
        assert "pattern" in error_text(await docs.call_tool("save_rule", {"space": "eng"} | new))
        assert "one of them" in error_text(await docs.call_tool("save_rule", {}))
        body = {"space": "eng", "pattern": RULE["title"]} | new
        saved = payload(await docs.call_tool("save_rule", body))
        assert saved["missing"] == ["owner"], "a page belongs to a person"
        nobody = await docs.call_tool("save_rule", {"id": saved["id"], "owner": "nadie"})
        assert "@nadie can't own a page" in error_text(nobody)
        done = {"id": saved["id"], "owner": "fernando"}
        assert payload(await docs.call_tool("save_rule", done))["missing"] == []
        bad = await docs.call_tool("save_rule", {"id": saved["id"], "tickets": ["PA-404"]})
        assert "PA-404 not found" in error_text(bad)
        sent = {"id": saved["id"], "change_note": "Twice in a month."}
        assert payload(await docs.call_tool("submit_for_publication", sent))["status"] == "pending"
        [mine] = payload(await docs.call_tool("list_rules", {"project": "PA"}))["waiting"]
        assert (mine["times"], mine["tickets"]) == (2, ["PA-1: the menu kept a copy", "PA-2"])

    # It waits for who decides and for nobody else, and it is not a rule yet.
    assert await listed(client, board.viewer) == {"items": [], "waiting": []}
    [waiting] = (await listed(client, board.instance))["waiting"]
    r = await client.post(
        f"{API}/submissions/{waiting['submission_id']}/approve",
        headers=board.instance.headers,
        json={},
    )
    assert r.status_code == 201, r.text
    [rule] = (await listed(client, board.viewer))["items"]
    assert rule["title"] == RULE["title"]
    assert (await listed(client, board.instance))["waiting"] == []
