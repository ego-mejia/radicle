from httpx import AsyncClient

from tests.conftest import Actor, bearer_for_new_human, make_project, new_agent

SKILL_MD = "---\nname: import-jira\n---\n# Import from Jira\n"
FILES = [
    {"path": "scripts/import.py", "content": "print('hi')"},
    {"path": "SKILL.md", "content": SKILL_MD},
]


async def test_create_list_and_read_a_skill(client: AsyncClient, admin: Actor) -> None:
    await make_project(client, admin, "RAD")
    bolt = await new_agent(client, admin, "bolt")
    body = {
        "slug": "import-jira",
        "name": "Import from Jira",
        "description": "Reads Jira's CSV and creates the tickets.",
        "when_to_use": "When someone brings a Jira project.",
        "project": "RAD",
        "files": FILES,
    }
    r = await client.post("/api/v1/skills", headers=bolt.headers, json=body)
    assert r.status_code == 201, r.text
    skill = r.json()
    assert skill["project"] == "RAD" and skill["created_by"] == "bolt"
    assert skill["approved_version"] is None
    assert skill["latest"]["number"] == 1 and skill["latest"]["status"] == "draft"

    mona = await bearer_for_new_human(client, admin, "monica")
    r = await client.get("/api/v1/skills", headers=mona.headers)
    assert [s["slug"] for s in r.json()] == ["import-jira"]
    r = await client.get("/api/v1/skills/import-jira/versions/1", headers=mona.headers)
    assert [f["path"] for f in r.json()["files"]] == ["SKILL.md", "scripts/import.py"]


async def test_drafts_edit_the_newest_draft(client: AsyncClient, admin: Actor) -> None:
    body = {"slug": "diagrams", "name": "Diagrams", "files": FILES}
    await client.post("/api/v1/skills", headers=admin.headers, json=body)
    files = [*FILES, {"path": "references/shapes.md", "content": "boxes"}]
    r = await client.post(
        "/api/v1/skills/diagrams/versions",
        headers=admin.headers,
        json={"files": files, "note": "Shapes"},
    )
    assert r.status_code == 200, r.text
    assert r.json()["number"] == 1 and r.json()["note"] == "Shapes"
    assert len(r.json()["files"]) == 3
    r = await client.get("/api/v1/skills/diagrams", headers=admin.headers)
    assert [v["number"] for v in r.json()["versions"]] == [1]


async def test_skill_errors(client: AsyncClient, admin: Actor) -> None:
    def body(**extra: object) -> dict[str, object]:
        return {"slug": "x", "name": "X", "files": FILES, **extra}

    url = "/api/v1/skills"
    r = await client.post(url, headers=admin.headers, json=body(slug="Not A Slug"))
    assert r.status_code == 422 and r.json()["type"].endswith("/invalid_skill")
    r = await client.post(url, headers=admin.headers, json=body(files=FILES[:1]))
    assert r.status_code == 422 and r.json()["type"].endswith("/missing_skill_md")
    bad = [*FILES, {"path": "../etc/passwd", "content": ""}]
    r = await client.post(url, headers=admin.headers, json=body(files=bad))
    assert r.status_code == 422
    r = await client.post(url, headers=admin.headers, json=body(project="NOPE"))
    assert r.status_code == 422
    assert (await client.post(url, headers=admin.headers, json=body())).status_code == 201
    r = await client.post(url, headers=admin.headers, json=body())
    assert r.status_code == 409 and r.json()["type"].endswith("/duplicate_skill")
    r = await client.get("/api/v1/skills/nope", headers=admin.headers)
    assert r.status_code == 404
    r = await client.get("/api/v1/skills/x/versions/9", headers=admin.headers)
    assert r.status_code == 404 and r.json()["type"].endswith("/skill_version_not_found")


async def test_review_flow_and_test_results(client: AsyncClient, admin: Actor) -> None:
    bolt = await new_agent(client, admin, "bolt")
    body = {"slug": "diagrams", "name": "Diagrams", "files": FILES}
    await client.post("/api/v1/skills", headers=bolt.headers, json=body)
    url = "/api/v1/skills/diagrams/versions/1"
    r = await client.post(
        f"{url}/test-results",
        headers=bolt.headers,
        json={"passed": 4, "total": 5, "log": "case 3 failed"},
    )
    assert r.status_code == 200 and r.json()["tests_passed"] == 4
    assert r.json()["test_log"] == "case 3 failed"
    r = await client.post(f"{url}/submit", headers=bolt.headers)
    assert r.status_code == 200 and r.json()["status"] == "in_review"
    # Saving files now starts v2 instead of changing what is in review.
    r = await client.post(
        "/api/v1/skills/diagrams/versions", headers=bolt.headers, json={"files": FILES}
    )
    assert r.json()["number"] == 2 and r.json()["status"] == "draft"

    r = await client.post(f"{url}/approve", headers=bolt.headers)
    assert r.status_code == 403 and r.json()["type"].endswith("/skill_decision_forbidden")
    mona = await bearer_for_new_human(client, admin, "monica")
    r = await client.post(f"{url}/approve", headers=mona.headers)
    assert r.status_code == 403
    r = await client.post(f"{url}/approve", headers=admin.headers)
    assert r.status_code == 200 and r.json()["decided_by"] == "fernando"
    r = await client.get("/api/v1/skills/diagrams", headers=mona.headers)
    assert r.json()["approved_version"] == 1 and r.json()["latest"]["number"] == 2

    r = await client.post(f"{url}/reject", headers=admin.headers)
    assert r.status_code == 409 and r.json()["type"].endswith("/skill_not_in_review")
    r = await client.post(f"{url}/submit", headers=admin.headers)
    assert r.status_code == 409 and r.json()["type"].endswith("/skill_not_draft")
    r = await client.post(
        f"{url}/test-results", headers=admin.headers, json={"passed": 6, "total": 5}
    )
    assert r.status_code == 422


async def test_assign_skills_to_agents(client: AsyncClient, admin: Actor) -> None:
    await new_agent(client, admin, "bolt")
    await new_agent(client, admin, "lupa")
    body = {"slug": "diagrams", "name": "Diagrams", "files": FILES}
    await client.post("/api/v1/skills", headers=admin.headers, json=body)
    url = "/api/v1/skills/diagrams/agents"
    for handle in ("lupa", "bolt", "bolt"):
        r = await client.put(f"{url}/{handle}", headers=admin.headers)
        assert r.status_code == 200, r.text
    assert r.json()["agents"] == ["bolt", "lupa"]
    r = await client.delete(f"{url}/lupa", headers=admin.headers)
    assert r.json()["agents"] == ["bolt"]

    r = await client.put(f"{url}/fernando", headers=admin.headers)
    assert r.status_code == 404, "a person is not an agent"
    mona = await bearer_for_new_human(client, admin, "monica")
    r = await client.put(f"{url}/lupa", headers=mona.headers)
    assert r.status_code == 403
    r = await client.get("/api/v1/skills", headers=mona.headers)
    assert r.json()[0]["agents"] == ["bolt"]


async def test_a_skill_that_is_off_stays_out_of_the_agents_folder(
    client: AsyncClient, admin: Actor
) -> None:
    await new_agent(client, admin, "bolt")
    body = {"slug": "diagrams", "name": "Diagrams", "files": FILES}
    await client.post("/api/v1/skills", headers=admin.headers, json=body)
    url = "/api/v1/skills/diagrams"
    for step in ("submit", "approve"):
        await client.post(f"{url}/versions/1/{step}", headers=admin.headers)
    await client.put(f"{url}/agents/bolt", headers=admin.headers)

    async def loads() -> bool:
        r = await client.get("/api/v1/agents/bolt/folder", headers=admin.headers)
        return any(f["path"].startswith("skills/diagrams/") for f in r.json()["files"])

    assert await loads()
    r = await client.put(f"{url}/allowed", headers=admin.headers, json={"allowed": False})
    assert r.status_code == 200 and r.json()["allowed"] is False
    assert r.json()["agents"] == ["bolt"] and not await loads()
    await client.put(f"{url}/allowed", headers=admin.headers, json={"allowed": True})
    assert await loads()

    r = await client.put("/api/v1/skills/nope/allowed", headers=admin.headers, json=body)
    assert r.status_code == 422
    r = await client.put(
        "/api/v1/skills/nope/allowed", headers=admin.headers, json={"allowed": True}
    )
    assert r.status_code == 404 and r.json()["type"].endswith("/skill_not_found")
    mona = await bearer_for_new_human(client, admin, "monica")
    r = await client.put(f"{url}/allowed", headers=mona.headers, json={"allowed": False})
    assert r.status_code == 403
