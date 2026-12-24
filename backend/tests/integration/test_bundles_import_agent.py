"""Importing an agent from a .radicle file (ADR 0054, D5): a new agent without tokens, its
prompt and skills in To approve, and its permissions set only when it is new."""

import json

from httpx import AsyncClient

from radicle.docket.services import bundle_format
from tests.conftest import Actor, bearer_for_new_human
from tests.integration.test_agent_folder import build_bolt
from tests.integration.test_bundles_import import send

API = "/api/v1"


def rehandle(data: bytes, handle: str, tasks: list[dict] | None = None, **agent: object) -> bytes:
    """The same agent as another instance would export it, under another handle."""
    bundle = bundle_format.unpack(data)
    meta, files = bundle.manifest, dict(bundle.files)
    for entry in meta["contents"]:
        if entry["kind"] in ("agent", "prompt"):
            entry["ref"] = handle
    info = json.loads(files["agent.json"])
    info["agent"] |= {"handle": handle, "display_name": handle.title(), **agent}
    info["tasks"] += tasks or []
    files["agent.json"] = json.dumps(info)
    return bundle_format.pack(meta, list(files.items()))


def actions(plan: dict) -> list[tuple[str, str, str, int | None]]:
    return [(i["kind"], i["ref"], i["action"], i["version"]) for i in plan["items"]]


async def test_import_an_agent_twice_then_a_newer_one(client: AsyncClient, admin: Actor) -> None:
    await build_bolt(client, admin)
    profile = {"role": "Backend", "color": "#f0a33a"}
    r = await client.patch(f"{API}/agents/bolt", headers=admin.headers, json=profile)
    assert r.status_code == 200, r.text
    exported = (await client.get(f"{API}/agents/bolt/bundle")).content
    data = rehandle(exported, "rayo", mcp_tools=["get_ticket", "time_travel"])

    r = await send(client, admin, "preview", data)
    assert r.status_code == 200, r.text
    plan = r.json()
    made = [
        ("agent", "rayo", "create", None),
        ("prompt", "rayo", "create", 1),
        ("skill", "diagrams", "unchanged", 1),  # the same files, approved here already
    ]
    assert actions(plan) == made
    assert (plan["items"][0]["new_tasks"], plan["items"][0]["new_cases"]) == (1, 1)
    assert plan["warnings"] == [{"code": "unknown_tools", "items": ["time_travel"]}]
    assert (await client.get(f"{API}/agents/rayo")).status_code == 404, "preview writes nothing"

    r = await send(client, admin, "import", data)
    assert actions(r.json()) == made
    agent = (await client.get(f"{API}/agents/rayo")).json()
    assert (agent["display_name"], agent["role"], agent["color"]) == ("Rayo", "Backend", "#F0A33A")
    assert agent["sprout"] == "bolt"
    user = (await client.get(f"{API}/users/rayo", headers=admin.headers)).json()
    assert user["mcp_tools"] == ["get_ticket"]
    tokens = await client.get(f"{API}/users/rayo/tokens", headers=admin.headers)
    assert tokens.json()["items"] == [], "an imported agent has no token"
    versions = (await client.get(f"{API}/agents/rayo/prompt-versions")).json()
    assert [(v["number"], v["status"], v["body"]) for v in versions] == [
        (1, "proposed", "# Bolt\nRun the tests.")
    ]
    tasks = (await client.get(f"{API}/agents/rayo/tasks")).json()
    assert [(t["trigger"], t["enabled"]) for t in tasks] == [("Every morning | early", True)]
    cases = (await client.get(f"{API}/agents/rayo/eval-cases")).json()
    assert [c["name"] for c in cases] == ["Tests fail"]
    assert "rayo" in (await client.get(f"{API}/skills/diagrams")).json()["agents"]

    again = (await send(client, admin, "import", data)).json()
    assert [i["action"] for i in again["items"]] == ["unchanged"] * 3

    # A newer file: the profile and the new task arrive, the permissions stay.
    task = {"trigger": "Fridays", "action": "Clean up", "enabled": False}
    newer = rehandle(exported, "rayo", [task], mcp_tools=None, role="Docs")
    r = await send(client, admin, "import", newer)
    assert actions(r.json())[0] == ("agent", "rayo", "update", None)
    assert r.json()["items"][0]["new_tasks"] == 1
    assert r.json()["warnings"] == [{"code": "permissions_kept", "items": []}]
    agent = (await client.get(f"{API}/agents/rayo")).json()
    assert (agent["role"], agent["sprout"]) == ("Docs", "bolt"), "the sprout it brings stays"
    user = (await client.get(f"{API}/users/rayo", headers=admin.headers)).json()
    assert user["mcp_tools"] == ["get_ticket"]
    tasks = (await client.get(f"{API}/agents/rayo/tasks")).json()
    assert [(t["trigger"], t["enabled"]) for t in tasks][-1] == ("Fridays", False)


async def test_its_own_file_back_changes_nothing(client: AsyncClient, admin: Actor) -> None:
    await build_bolt(client, admin)
    exported = (await client.get(f"{API}/agents/bolt/bundle")).content
    r = await send(client, admin, "import", exported)
    assert actions(r.json()) == [
        ("agent", "bolt", "unchanged", None),
        ("prompt", "bolt", "unchanged", 1),
        ("skill", "diagrams", "unchanged", 1),
    ]
    assert r.json()["warnings"] == []


async def test_who_may_import_an_agent(client: AsyncClient, admin: Actor) -> None:
    bolt = await build_bolt(client, admin)
    mona = await bearer_for_new_human(client, admin, "monica")
    exported = (await client.get(f"{API}/agents/bolt/bundle")).content
    for actor in (mona, bolt):
        r = await send(client, actor, "preview", exported)
        assert r.status_code == 403 and r.json()["type"].endswith("/bundle_agent_forbidden")
    r = await send(client, admin, "import", rehandle(exported, "monica"))
    assert r.status_code == 409 and "is a person here" in r.json()["detail"]
    bundle = bundle_format.unpack(exported)
    files = [(p, c) for p, c in bundle.files.items() if p != "agent.json"]
    r = await send(client, admin, "import", bundle_format.pack(bundle.manifest, files))
    assert r.status_code == 422 and "no valid agent.json" in r.json()["detail"]
