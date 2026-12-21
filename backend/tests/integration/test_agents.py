from httpx import AsyncClient

from tests.conftest import Actor, bearer_for_new_human, new_agent


async def test_list_and_get_agents_with_profile(client: AsyncClient, admin: Actor) -> None:
    await new_agent(client, admin, "bolt")
    await new_agent(client, admin, "atlas")
    r = await client.patch(
        "/api/v1/agents/bolt",
        headers=admin.headers,
        json={"department": "Backend", "role": "Backend developer", "color": "#f0a33a"},
    )
    assert r.status_code == 200, r.text
    assert r.json()["color"] == "#F0A33A"

    mona = await bearer_for_new_human(client, admin, "monica")
    r = await client.get("/api/v1/agents", headers=mona.headers)
    assert r.status_code == 200
    by_handle = {a["handle"]: a for a in r.json()}
    assert list(by_handle) == ["atlas", "bolt"]
    assert by_handle["bolt"]["department"] == "Backend"
    assert by_handle["atlas"] == {**by_handle["atlas"], "department": "", "role": "", "color": None}

    r = await client.get("/api/v1/agents/@bolt", headers=mona.headers)
    assert r.json()["role"] == "Backend developer"

    r = await client.patch("/api/v1/agents/bolt", headers=admin.headers, json={"color": None})
    assert r.json()["color"] is None and r.json()["department"] == "Backend"


async def test_each_agent_has_a_sprout(client: AsyncClient, admin: Actor) -> None:
    """ADR 0050: the role suggests a sprout until someone picks one; null goes back to it."""
    await new_agent(client, admin, "bolt")
    url = "/api/v1/agents/bolt"
    assert (await client.get(url, headers=admin.headers)).json()["sprout"] == "leaves"
    r = await client.patch(url, headers=admin.headers, json={"role": "Desarrollo backend"})
    assert r.json()["sprout"] == "bolt"
    r = await client.patch(url, headers=admin.headers, json={"sprout": "feather"})
    assert r.status_code == 200, r.text
    assert r.json()["sprout"] == "feather"
    r = await client.patch(url, headers=admin.headers, json={"role": "QA"})
    assert r.json()["sprout"] == "feather", "a picked sprout stays when the role changes"
    r = await client.patch(url, headers=admin.headers, json={"sprout": None})
    assert r.json()["sprout"] == "magnifier"


async def test_agent_errors(client: AsyncClient, admin: Actor) -> None:
    await new_agent(client, admin, "bolt")
    r = await client.get("/api/v1/agents/nobody", headers=admin.headers)
    assert r.status_code == 404 and r.json()["type"].endswith("/agent_not_found")
    r = await client.get("/api/v1/agents/fernando", headers=admin.headers)
    assert r.status_code == 404, "a human is not an agent"
    r = await client.patch("/api/v1/agents/bolt", headers=admin.headers, json={"color": "lime"})
    assert r.status_code == 422 and r.json()["type"].endswith("/invalid_color")
    r = await client.patch("/api/v1/agents/bolt", headers=admin.headers, json={"sprout": "rose"})
    assert r.status_code == 422 and r.json()["type"].endswith("/invalid_sprout")
    assert "leaves, bolt, pixels" in r.json()["detail"]
    r = await client.patch("/api/v1/agents/bolt", headers=admin.headers, json={"tier": "alfa"})
    assert r.status_code == 422


async def test_only_admins_change_agents(client: AsyncClient, admin: Actor) -> None:
    await new_agent(client, admin, "bolt")
    mona = await bearer_for_new_human(client, admin, "monica")
    r = await client.patch("/api/v1/agents/bolt", headers=mona.headers, json={"role": "Boss"})
    assert r.status_code == 403
    r = await client.patch("/api/v1/agents/bolt", headers=mona.headers, json={"sprout": "fan"})
    assert r.status_code == 403
    r = await client.get("/api/v1/agents/bolt", headers=mona.headers)
    assert r.status_code == 200


async def test_standing_tasks(client: AsyncClient, admin: Actor) -> None:
    await new_agent(client, admin, "bolt")
    url = "/api/v1/agents/bolt/tasks"
    first = await client.post(
        url,
        headers=admin.headers,
        json={"trigger": "When review asks for changes", "action": "Fix the PR"},
    )
    assert first.status_code == 201, first.text
    second = await client.post(
        url, headers=admin.headers, json={"trigger": "Every morning", "action": "Check main"}
    )
    task_id = second.json()["id"]

    r = await client.patch(f"{url}/{task_id}", headers=admin.headers, json={"enabled": False})
    assert r.status_code == 200 and r.json()["enabled"] is False
    r = await client.get(url, headers=admin.headers)
    assert [(t["action"], t["enabled"]) for t in r.json()] == [
        ("Fix the PR", True),
        ("Check main", False),
    ]

    r = await client.patch(f"{url}/{task_id}", headers=admin.headers, json={"action": " "})
    assert r.status_code == 422 and r.json()["type"].endswith("/required")
    r = await client.delete(f"{url}/{task_id}", headers=admin.headers)
    assert r.status_code == 204
    r = await client.delete(f"{url}/{task_id}", headers=admin.headers)
    assert r.status_code == 404 and r.json()["type"].endswith("/task_not_found")

    for i in range(29):
        r = await client.post(url, headers=admin.headers, json={"trigger": f"T{i}", "action": "A"})
        assert r.status_code == 201
    r = await client.post(url, headers=admin.headers, json={"trigger": "One more", "action": "A"})
    assert r.status_code == 422 and r.json()["type"].endswith("/too_many_tasks")


async def test_agent_summary(client: AsyncClient, admin: Actor) -> None:
    await new_agent(client, admin, "bolt")
    url = "/api/v1/agents/bolt"
    r = await client.get(url, headers=admin.headers)
    assert (r.json()["prompt_in_use"], r.json()["prompts_pending"], r.json()["tasks_enabled"]) == (
        None,
        0,
        0,
    )
    for body in ("v1", "v2", "v3"):
        await client.post(f"{url}/prompt-versions", headers=admin.headers, json={"body": body})
    await client.post(f"{url}/prompt-versions/1/approve", headers=admin.headers)
    await client.post(f"{url}/prompt-versions/2/approve", headers=admin.headers)
    for on in (True, False):
        task = await client.post(
            f"{url}/tasks", headers=admin.headers, json={"trigger": "Daily", "action": "Check"}
        )
        await client.patch(
            f"{url}/tasks/{task.json()['id']}", headers=admin.headers, json={"enabled": on}
        )
    r = await client.get("/api/v1/agents", headers=admin.headers)
    bolt = r.json()[0]
    assert (bolt["prompt_in_use"], bolt["prompts_pending"], bolt["tasks_enabled"]) == (2, 1, 1)
    r = await client.patch(url, headers=admin.headers, json={"role": "Backend"})
    assert r.json()["prompt_in_use"] == 2 and r.json()["tasks_enabled"] == 1
