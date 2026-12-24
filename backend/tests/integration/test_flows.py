from typing import Any

from httpx import AsyncClient

from tests.conftest import Team

URL = "/api/v1/flows"


def definition(build: dict[str, Any] | None = None) -> dict[str, Any]:
    """Plan, build, review (back to build up to twice), ship."""
    return {
        "start": "plan",
        "stages": [
            {"key": "plan", "name": "Plan", "role": "Líder técnico", "gate": "human"},
            {"key": "build", "name": "Build", "agent": "agent-backend", **(build or {})},
            {"key": "review", "name": "Review", "role": "Mónica", "ports": {"out": ["ok", "redo"]}},
            {"key": "ship", "name": "Ship", "role": "Mónica", "position": {"x": 600, "y": 0}},
        ],
        "edges": [
            {"from": "plan", "to": "build"},
            {"from": "build", "to": "review"},
            {"from": "review", "to": "ship", "port": "ok", "when": "Approved"},
            {"from": "review", "to": "build", "port": "redo", "when": "Redo", "max_loops": 2},
        ],
    }


def body(slug: str = "ship-a-feature", **extra: Any) -> dict[str, Any]:
    return {"slug": slug, "name": "Ship a feature", "definition": definition(), **extra}


async def test_a_template_and_a_project_copy(client: AsyncClient, team: Team) -> None:
    r = await client.post(URL, headers=team.instance.headers, json=body(ticket_type="task"))
    assert r.status_code == 201, r.text
    flow = r.json()
    assert flow["scope"] == "global" and flow["project"] is None
    assert flow["latest"]["number"] == 1 and flow["latest"]["status"] == "draft"
    assert flow["published_version"] is None and flow["ticket_type"] == "task"
    plan = flow["definition"]["stages"][0]
    assert plan["gate"] == "human" and plan["ports"] == {"in": ["in"], "out": ["out"]}
    assert flow["definition"]["stages"][3]["position"] == {"x": 600, "y": 0}

    # Anyone signed in reads the templates; a project shows the ones it has not overridden.
    r = await client.get(URL, headers=team.outsider.headers)
    assert [f["slug"] for f in r.json()] == ["ship-a-feature"]
    r = await client.get(URL, headers=team.member.headers, params={"project": "PA"})
    assert [(f["slug"], f["scope"]) for f in r.json()] == [("ship-a-feature", "global")]

    copy = {"slug": "ship-a-feature", "name": "Ship in PA", "project": "PA"}
    r = await client.post(
        URL, headers=team.member.headers, json={**copy, "based_on": "ship-a-feature"}
    )
    assert r.status_code == 201, r.text
    assert r.json()["scope"] == "project" and r.json()["based_on"] == "ship-a-feature"
    assert r.json()["definition"] == flow["definition"]

    r = await client.get(URL, headers=team.member.headers, params={"project": "PA"})
    assert [(f["name"], f["scope"]) for f in r.json()] == [("Ship in PA", "project")]
    r = await client.get(f"{URL}/ship-a-feature", headers=team.viewer.headers)
    assert r.json()["scope"] == "global"
    r = await client.get(
        f"{URL}/ship-a-feature", headers=team.viewer.headers, params={"project": "PA"}
    )
    assert r.json()["name"] == "Ship in PA" and r.json()["created_by"] == "luis"


async def test_flow_errors(client: AsyncClient, team: Team) -> None:
    async def create(**extra: Any) -> tuple[int, str]:
        r = await client.post(URL, headers=team.instance.headers, json=body(**extra))
        return r.status_code, r.json().get("type", "").rsplit("/", 1)[-1]

    assert await create(slug="Not A Slug") == (422, "invalid_flow")
    assert (await create(ticket_type="epic"))[0] == 422
    assert await create(definition=None) == (422, "invalid_flow")
    assert await create(based_on="ship-a-feature") == (422, "invalid_flow")
    assert await create(project="PA", based_on="nope") == (422, "invalid_flow")
    assert await create(project="NOPE") == (404, "project_not_found")
    broken = definition()
    broken["edges"].pop()
    broken["edges"][-1]["to"] = "plan"
    assert await create(definition=broken) == (422, "invalid_flow")
    for build in ({"agent": "nadie"}, {"agent": "luis"}, {"skills": ["no-such-skill"]}):
        r = await client.post(
            URL, headers=team.instance.headers, json=body(definition=definition(build))
        )
        assert r.status_code == 422 and r.json()["errors"][0]["field"].startswith(
            "definition.stages.1"
        ), r.text

    assert await create() == (201, "")
    assert await create() == (409, "duplicate_flow")
    assert await create(project="PA") == (201, "")
    r = await client.get(f"{URL}/nope", headers=team.member.headers, params={"project": "PA"})
    assert r.status_code == 404 and r.json()["type"].endswith("/flow_not_found")


async def test_flow_permissions(client: AsyncClient, team: Team) -> None:
    r = await client.post(URL, headers=team.admin.headers, json=body())
    assert r.status_code == 403 and r.json()["type"].endswith("/flow_global_forbidden")
    r = await client.post(URL, headers=team.viewer.headers, json=body(project="PA"))
    assert r.status_code == 403 and r.json()["type"].endswith("/insufficient_role")
    r = await client.post(URL, headers=team.outsider.headers, json=body(project="PA"))
    assert r.status_code == 404
    r = await client.get(URL, headers=team.outsider.headers, params={"project": "PA"})
    assert r.status_code == 404
    # Agents draft a project's flows like any member.
    r = await client.post(URL, headers=team.agent.headers, json=body(project="PA"))
    assert r.status_code == 201 and r.json()["created_by"] == "agent-backend"
