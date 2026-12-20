from httpx import AsyncClient

from tests.conftest import Actor, bearer_for_new_human, new_agent

URL = "/api/v1/agents/bolt/prompt-versions"


async def test_propose_approve_and_reject(client: AsyncClient, admin: Actor) -> None:
    bolt = await new_agent(client, admin, "bolt")
    r = await client.post(URL, headers=admin.headers, json={"body": "# Bolt\nYou write the API."})
    assert r.status_code == 201, r.text
    assert r.json()["number"] == 1 and r.json()["status"] == "proposed"
    assert r.json()["proposed_by"] == "fernando" and r.json()["in_use"] is False

    r = await client.post(f"{URL}/1/approve", headers=admin.headers)
    assert r.status_code == 200, r.text
    assert r.json()["status"] == "approved" and r.json()["in_use"] is True
    assert r.json()["decided_by"] == "fernando"

    # The agent proposes v2 for itself; a person rejects it, so v1 stays in use.
    r = await client.post(
        URL, headers=bolt.headers, json={"body": "Run the tests first.", "note": "Tests first"}
    )
    assert r.json()["number"] == 2 and r.json()["proposed_by"] == "bolt"
    r = await client.post(f"{URL}/2/reject", headers=admin.headers)
    assert r.json()["status"] == "rejected" and r.json()["in_use"] is False

    mona = await bearer_for_new_human(client, admin, "monica")
    r = await client.get(URL, headers=mona.headers)
    assert [(v["number"], v["status"], v["in_use"]) for v in r.json()] == [
        (2, "rejected", False),
        (1, "approved", True),
    ]


async def test_prompt_errors(client: AsyncClient, admin: Actor) -> None:
    await new_agent(client, admin, "bolt")
    r = await client.post(URL, headers=admin.headers, json={"body": "   "})
    assert r.status_code == 422 and r.json()["type"].endswith("/invalid_prompt")
    r = await client.post(f"{URL}/9/approve", headers=admin.headers)
    assert r.status_code == 404 and r.json()["type"].endswith("/prompt_version_not_found")
    await client.post(URL, headers=admin.headers, json={"body": "v1"})
    await client.post(f"{URL}/1/approve", headers=admin.headers)
    r = await client.post(f"{URL}/1/reject", headers=admin.headers)
    assert r.status_code == 409 and r.json()["type"].endswith("/prompt_already_decided")
    r = await client.get("/api/v1/agents/nobody/prompt-versions", headers=admin.headers)
    assert r.status_code == 404


async def test_who_proposes_and_decides(client: AsyncClient, admin: Actor) -> None:
    bolt = await new_agent(client, admin, "bolt")
    await new_agent(client, admin, "lupa")
    # An agent proposes only its own prompt and never decides.
    r = await client.post(
        "/api/v1/agents/lupa/prompt-versions", headers=bolt.headers, json={"body": "x"}
    )
    assert r.status_code == 403 and r.json()["type"].endswith("/not_your_prompt")
    await client.post(URL, headers=bolt.headers, json={"body": "Mine."})
    r = await client.post(f"{URL}/1/approve", headers=bolt.headers)
    assert r.status_code == 403
    # A person who is not an instance admin proposes but does not decide.
    mona = await bearer_for_new_human(client, admin, "monica")
    r = await client.post(URL, headers=mona.headers, json={"body": "Hers."})
    assert r.status_code == 201
    r = await client.post(f"{URL}/2/approve", headers=mona.headers)
    assert r.status_code == 403 and r.json()["type"].endswith("/prompt_decision_forbidden")
