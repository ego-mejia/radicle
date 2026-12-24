"""Planning across projects (RAD-187): milestones and open sprints of several projects in one
call, and nobody sees the rows of a project they cannot see."""

import pytest
from httpx import AsyncClient

from tests.conftest import Team, new_ticket
from tests.mcp.conftest import McpFor, error_text, payload
from tests.mcp.conftest import mcp_for as mcp_for  # the fixture

API = "/api/v1"


async def project(client: AsyncClient, team: Team, key: str, name: str, *members: str) -> None:
    admin = team.instance.headers
    r = await client.post(f"{API}/projects", headers=admin, json={"key": key, "name": name})
    assert r.status_code == 201, r.text
    await client.post(f"{API}/projects/{key}/areas", headers=admin, json={"name": "Web"})
    for handle in members:
        r = await client.put(
            f"{API}/projects/{key}/members/{handle}", headers=admin, json={"role": "member"}
        )
        assert r.status_code == 200, r.text


@pytest.fixture
async def plan(client: AsyncClient, board: Team) -> Team:
    """PA (V1, target 2026-12-15, tickets from Nov 2) and PB (Beta without target, a scrum
    board with an active and a future sprint) for luis; PC only for the instance admin."""
    admin = board.instance.headers
    await new_ticket(client, board.admin, milestone="V1", start_date="2026-11-02")
    await new_ticket(client, board.admin, milestone="V1", due_date="2026-11-20")
    await project(client, board, "PB", "Tienda", "luis")
    await project(client, board, "PC", "Oculto")
    for key, name in (("PB", "Beta"), ("PC", "Secreto")):
        r = await client.post(
            f"{API}/projects/{key}/milestones", headers=admin, json={"name": name}
        )
        assert r.status_code == 201, r.text
    r = await client.post(
        f"{API}/projects/PB/tickets",
        headers=admin,
        json={
            "type": "task",
            "title": "Carrito",
            "area": "Web",
            "milestone": "Beta",
            "due_date": "2027-01-10",
        },
    )
    assert r.status_code == 201, r.text
    for key in ("PB", "PC"):
        r = await client.post(
            f"{API}/projects/{key}/boards", headers=admin, json={"name": "Scrum", "kind": "scrum"}
        )
        scrum = r.json()["id"]
        later = await client.post(f"{API}/boards/{scrum}/sprints", headers=admin, json={})
        now = await client.post(f"{API}/boards/{scrum}/sprints", headers=admin, json={})
        r = await client.post(
            f"{API}/sprints/{now.json()['id']}/start",
            headers=admin,
            json={"start_date": "2026-12-21", "end_date": "2027-01-01"},
        )
        assert r.status_code == 200 and later.status_code == 201, r.text
    return board


async def test_milestones_and_sprints_of_every_project(client: AsyncClient, plan: Team) -> None:
    r = await client.get(f"{API}/planning", headers=plan.member.headers)
    assert r.status_code == 200, r.text
    data = r.json()
    assert [p["key"] for p in data["projects"]] == ["PA", "PB"]
    assert data["projects"][1]["name"] == "Tienda"
    v1, beta = data["milestones"]
    assert (v1["project_key"], v1["name"], v1["tickets"]) == ("PA", "V1", 2)
    assert (v1["start_date"], v1["end_date"], v1["target_date"]) == (
        "2026-11-02",
        "2026-12-15",
        "2026-12-15",
    )
    assert v1["state"] == "no_forecast" and v1["percent_by_count"] == 0
    # Without a target or a forecast the bar ends on its last ticket.
    assert (beta["project_key"], beta["name"], beta["target_date"]) == ("PB", "Beta", None)
    assert beta["end_date"] == "2027-01-10"
    states = [(s["project_key"], s["board_name"], s["state"]) for s in data["sprints"]]
    assert states == [("PB", "Scrum", "active"), ("PB", "Scrum", "future")]
    assert data["sprints"][0]["start_date"] == "2026-12-21"

    # The instance admin sees PC too.
    r = await client.get(f"{API}/planning", headers=plan.instance.headers)
    assert [p["key"] for p in r.json()["projects"]] == ["PA", "PB", "PC"]
    assert {m["name"] for m in r.json()["milestones"]} == {"V1", "Beta", "Secreto"}


async def test_filter_by_one_or_several_projects(client: AsyncClient, plan: Team) -> None:
    r = await client.get(f"{API}/planning?projects=pb", headers=plan.member.headers)
    assert r.status_code == 200, r.text
    data = r.json()
    assert [p["key"] for p in data["projects"]] == ["PB"]
    assert {m["project_key"] for m in data["milestones"]} == {"PB"}
    assert len(data["sprints"]) == 2
    r = await client.get(f"{API}/planning?projects=PB, PA,PB", headers=plan.member.headers)
    assert [p["key"] for p in r.json()["projects"]] == ["PA", "PB"]


async def test_bad_keys_say_what_is_valid(client: AsyncClient, plan: Team) -> None:
    r = await client.get(f"{API}/planning?projects=PA,no!", headers=plan.member.headers)
    assert r.status_code == 422 and "Invalid project key 'no!'" in r.json()["detail"]
    many = ",".join(f"P{i}" for i in range(51))
    r = await client.get(f"{API}/planning?projects={many}", headers=plan.member.headers)
    assert r.status_code == 422 and "at most 50" in r.json()["detail"]


async def test_nobody_sees_rows_of_a_project_they_cannot_see(
    client: AsyncClient, plan: Team
) -> None:
    # Asking for PC by key gives nothing, the same as a key that does not exist.
    for query in ("PC", "PC,ZZ"):
        r = await client.get(f"{API}/planning?projects={query}", headers=plan.member.headers)
        assert r.status_code == 200, r.text
        assert r.json() == {"projects": [], "milestones": [], "sprints": []}
    r = await client.get(f"{API}/planning", headers=plan.member.headers)
    assert "Secreto" not in r.text and "PC" not in {p["key"] for p in r.json()["projects"]}
    r = await client.get(f"{API}/planning", headers=plan.outsider.headers)
    assert r.json() == {"projects": [], "milestones": [], "sprints": []}
    async with AsyncClient(transport=client._transport, base_url="http://test") as anonymous:
        assert (await anonymous.get(f"{API}/planning")).status_code == 401


async def test_mcp_get_planning(client: AsyncClient, plan: Team, mcp_for: McpFor) -> None:
    async with mcp_for(plan.agent) as mcp:
        out = payload(await mcp.call_tool("get_planning", {}))
        assert out["projects"] == ["PA"]
        assert [m["name"] for m in out["milestones"]] == ["V1"]
        out = payload(await mcp.call_tool("get_planning", {"projects": ["PB"]}))
        assert out == {"projects": [], "milestones": [], "sprints": []}
        result = await mcp.call_tool("get_planning", {"projects": ["no!"]})
        assert "Invalid project key" in error_text(result)
