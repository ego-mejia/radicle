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
