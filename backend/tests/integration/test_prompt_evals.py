"""An agent's eval set and the results per prompt version (ADR 0049)."""

from httpx import AsyncClient

from tests.conftest import Actor, bearer_for_new_human, new_agent

API = "/api/v1/agents/bolt"


async def _versions(client: AsyncClient, admin: Actor) -> None:
    for body in ("Be brief.", "Be brief. Run the tests."):
        r = await client.post(f"{API}/prompt-versions", headers=admin.headers, json={"body": body})
        assert r.status_code == 201, r.text
    await client.post(f"{API}/prompt-versions/1/approve", headers=admin.headers)


async def test_cases_and_results_compare_two_versions(client: AsyncClient, admin: Actor) -> None:
    bolt = await new_agent(client, admin, "bolt")
    await _versions(client, admin)
    ids = []
    for name in ("Tests fail", "Clear ticket"):
        r = await client.post(
            f"{API}/eval-cases",
            headers=bolt.headers,
            json={"name": name, "input": f"Ticket: {name}", "expected": "Asks for review"},
        )
        assert r.status_code == 201, r.text
        assert r.json()["results"] == []
        ids.append(r.json()["id"])

    run = {"results": [{"case_id": ids[0], "passed": False}, {"case_id": ids[1], "passed": True}]}
    r = await client.post(f"{API}/prompt-versions/1/eval-results", headers=bolt.headers, json=run)
    assert r.status_code == 200, r.text
    assert r.json() == {"version": 1, "passed": 1, "total": 2}
    run = {"results": [{"case_id": i, "passed": True, "output": "Ran the tests"} for i in ids]}
    r = await client.post(f"{API}/prompt-versions/2/eval-results", headers=admin.headers, json=run)
    assert r.json() == {"version": 2, "passed": 2, "total": 2}
    # A new run of v1 replaces the earlier result of that case.
    run = {"results": [{"case_id": ids[0], "passed": True}]}
    r = await client.post(f"{API}/prompt-versions/1/eval-results", headers=bolt.headers, json=run)
    assert r.json() == {"version": 1, "passed": 2, "total": 2}

    mona = await bearer_for_new_human(client, admin, "monica")
    r = await client.get(f"{API}/eval-cases", headers=mona.headers)
    assert r.status_code == 200
    first = r.json()[0]
    assert first["name"] == "Tests fail"
    assert [(x["version"], x["passed"]) for x in first["results"]] == [(2, True), (1, True)]
    assert first["results"][0]["output"] == "Ran the tests"

    r = await client.delete(f"{API}/eval-cases/{ids[0]}", headers=admin.headers)
    assert r.status_code == 204
    r = await client.get(f"{API}/eval-cases", headers=mona.headers)
    assert [c["name"] for c in r.json()] == ["Clear ticket"]


async def test_eval_errors(client: AsyncClient, admin: Actor) -> None:
    await new_agent(client, admin, "bolt")
    await _versions(client, admin)
    r = await client.post(
        f"{API}/eval-cases", headers=admin.headers, json={"name": " ", "input": "x"}
    )
    assert r.status_code == 422 and r.json()["type"].endswith("/invalid_eval_case")
    run = {"results": [{"case_id": "00000000-0000-0000-0000-000000000000", "passed": True}]}
    r = await client.post(f"{API}/prompt-versions/1/eval-results", headers=admin.headers, json=run)
    assert r.status_code == 422 and r.json()["type"].endswith("/unknown_eval_case")
    r = await client.post(f"{API}/prompt-versions/9/eval-results", headers=admin.headers, json=run)
    assert r.status_code == 404 and r.json()["type"].endswith("/prompt_version_not_found")
    r = await client.delete(
        f"{API}/eval-cases/00000000-0000-0000-0000-000000000000", headers=admin.headers
    )
    assert r.status_code == 404 and r.json()["type"].endswith("/eval_case_not_found")
    r = await client.get("/api/v1/agents/ghost/eval-cases", headers=admin.headers)
    assert r.status_code == 404


async def test_who_keeps_the_eval_set(client: AsyncClient, admin: Actor) -> None:
    await new_agent(client, admin, "bolt")
    lupa = await new_agent(client, admin, "lupa")
    await _versions(client, admin)
    case = {"name": "Tests fail", "input": "Fix it"}
    # Another agent, or a person who is not an instance admin, cannot touch bolt's evals.
    mona = await bearer_for_new_human(client, admin, "monica")
    for actor in (lupa, mona):
        r = await client.post(f"{API}/eval-cases", headers=actor.headers, json=case)
        assert r.status_code == 403 and r.json()["type"].endswith("/not_your_evals")
    r = await client.post(f"{API}/eval-cases", headers=admin.headers, json=case)
    run = {"results": [{"case_id": r.json()["id"], "passed": True}]}
    r2 = await client.post(f"{API}/prompt-versions/1/eval-results", headers=lupa.headers, json=run)
    assert r2.status_code == 403
    r3 = await client.delete(f"{API}/eval-cases/{r.json()['id']}", headers=mona.headers)
    assert r3.status_code == 403
