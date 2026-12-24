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


async def test_drafts_and_publishing(client: AsyncClient, team: Team) -> None:
    r = await client.post(URL, headers=team.member.headers, json=body(project="PA"))
    assert r.status_code == 201, r.text
    base = f"{URL}/ship-a-feature/versions"
    pa = {"project": "PA"}
    draft = {"definition": definition({"deliverable": "A PR"}), "note": "Deliverable"}
    r = await client.post(base, headers=team.agent.headers, params=pa, json=draft)
    assert r.status_code == 200, r.text
    assert r.json()["number"] == 1 and r.json()["note"] == "Deliverable"
    assert r.json()["definition"]["stages"][1]["deliverable"] == "A PR"

    # A person who is a project admin publishes; agents and members only draft.
    for actor, code in ((team.agent, "flow_publish_forbidden"), (team.member, "insufficient_role")):
        r = await client.post(f"{base}/1/publish", headers=actor.headers, params=pa)
        assert r.status_code == 403 and r.json()["type"].endswith(f"/{code}"), r.text
    r = await client.post(f"{base}/1/publish", headers=team.admin.headers, params=pa)
    assert r.status_code == 200 and r.json()["published_by"] == "ana", r.text
    r = await client.post(f"{base}/1/publish", headers=team.admin.headers, params=pa)
    assert r.status_code == 409 and r.json()["type"].endswith("/flow_already_published")

    # Once v1 is published, a draft starts v2 and tickets keep following v1.
    r = await client.post(base, headers=team.member.headers, params=pa, json=draft)
    assert r.json()["number"] == 2 and r.json()["status"] == "draft"
    r = await client.get(f"{URL}/ship-a-feature", headers=team.viewer.headers, params=pa)
    assert r.json()["published_version"] == 1 and r.json()["latest"]["number"] == 2
    assert [v["number"] for v in r.json()["versions"]] == [2, 1]
    r = await client.get(f"{base}/1", headers=team.viewer.headers, params=pa)
    v1 = r.json()
    assert v1["status"] == "published" and v1["definition"]["stages"][1]["deliverable"] == "A PR"
    r = await client.get(f"{base}/9", headers=team.viewer.headers, params=pa)
    assert r.status_code == 404 and r.json()["type"].endswith("/flow_version_not_found")
    r = await client.post(base, headers=team.viewer.headers, params=pa, json=draft)
    assert r.status_code == 403


async def test_templates_are_changed_globally(client: AsyncClient, team: Team) -> None:
    await client.post(URL, headers=team.instance.headers, json=body())
    base = f"{URL}/ship-a-feature/versions"
    r = await client.post(f"{base}/1/publish", headers=team.instance.headers)
    assert r.status_code == 200, r.text
    later = {"definition": definition({"deliverable": "A PR"})}
    assert (await client.post(base, headers=team.instance.headers, json=later)).json()[
        "number"
    ] == 2

    # A project edits its own copy, never the template it sees.
    r = await client.post(base, headers=team.member.headers, params={"project": "PA"}, json=later)
    assert r.status_code == 409 and r.json()["type"].endswith("/flow_is_global")
    assert "based_on" in r.json()["detail"]
    r = await client.post(base, headers=team.admin.headers, json=later)
    assert r.status_code == 403 and r.json()["type"].endswith("/flow_global_forbidden")

    # A copy starts from the template's published version, not its newest draft.
    copy = {"slug": "ship-a-feature", "name": "Ship", "project": "PA", "based_on": "ship-a-feature"}
    r = await client.post(URL, headers=team.member.headers, json=copy)
    assert r.status_code == 201 and r.json()["definition"]["stages"][1]["deliverable"] == ""


async def test_a_flow_as_a_workflow(client: AsyncClient, team: Team) -> None:
    await client.post(URL, headers=team.member.headers, json=body(project="PA"))
    base, pa = f"{URL}/ship-a-feature", {"project": "PA"}
    r = await client.get(f"{base}/workflow", headers=team.viewer.headers, params=pa)
    assert r.status_code == 200, r.text
    wf = r.json()
    assert wf["version"] == 1
    assert [s["name"] for s in wf["statuses"]] == [
        "To Do",
        "Plan",
        "Build",
        "Review",
        "Ship",
        "Done",
    ]
    assert wf["statuses"][1]["gate"] == "human" and wf["statuses"][0]["stage"] is None
    redo = next(t for t in wf["transitions"] if t["name"] == "Redo")
    assert (redo["from_status"], redo["to_status"], redo["max_loops"]) == ("review", "build", 2)

    r = await client.get(
        f"{base}/workflow", headers=team.viewer.headers, params={**pa, "version": 9}
    )
    assert r.status_code == 404 and r.json()["type"].endswith("/flow_version_not_found")
    r = await client.get(f"{base}/workflow", headers=team.outsider.headers, params=pa)
    assert r.status_code == 404


async def test_a_draft_does_not_erase_a_later_change(client: AsyncClient, team: Team) -> None:
    h = team.member.headers
    flow = (await client.post(URL, headers=h, json=body(project="PA"))).json()
    url, params = f"{URL}/ship-a-feature/versions", {"project": "PA"}
    mine = {"definition": definition({"deliverable": "Mío"}), "since": flow["updated_at"]}
    r = await client.post(url, headers=h, params=params, json=mine)
    assert r.status_code == 200, r.text
    late = {"definition": definition({"deliverable": "Tarde"}), "since": flow["updated_at"]}
    r = await client.post(url, headers=h, params=params, json=late)
    assert r.status_code == 409 and r.json()["type"].endswith("flow_changed")
    now = (await client.get(f"{URL}/ship-a-feature", headers=h, params=params)).json()
    assert now["definition"]["stages"][1]["deliverable"] == "Mío"
    # A new draft after publishing counts as a change too.
    again = late | {"since": now["updated_at"]}
    r = await client.post(f"{url}/1/publish", headers=team.instance.headers, params=params)
    assert r.status_code == 200, r.text
    assert (await client.post(url, headers=h, params=params, json=again)).json()["number"] == 2
    assert (await client.post(url, headers=h, params=params, json=again)).status_code == 409
