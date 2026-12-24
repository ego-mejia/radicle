"""Importing a .radicle file (ADR 0054, D5): it lands in To approve, and twice is once."""

import pytest
from httpx import AsyncClient, Response

from radicle import __version__
from radicle.docket.services import bundle_format
from tests.conftest import Actor, bearer_for_new_human, new_agent
from tests.integration.test_agent_folder import build_bolt

API = "/api/v1"
MEDIA = "application/vnd.radicle+zip"


def skill_file(slug: str, body: str, *extra: tuple[str, str]) -> bytes:
    """A skill as another Radicle exports it."""
    entry = {"kind": "skill", "ref": slug, "name": slug.title(), "version": 3}
    entry |= {"status": "approved", "description": "Draws.", "when_to_use": "For diagrams."}
    files = [(f"skills/{slug}/SKILL.md", body), *((f"skills/{slug}/{p}", c) for p, c in extra)]
    return bundle_format.pack(bundle_format.manifest("skill", slug.title(), 3, [entry]), files)


async def send(
    client: AsyncClient, actor: Actor | None, step: str, data: bytes, agent: str | None = None
) -> Response:
    return await client.post(
        f"{API}/bundles/{step}",
        headers=actor.headers if actor else {},
        files={"file": ("shared.radicle", data, MEDIA)},
        data={"agent": agent} if agent else {},
    )


def item(r: Response) -> tuple[str, int | None]:
    assert r.status_code == 200, r.text
    only = r.json()["items"][0]
    return only["action"], only["version"]


async def test_import_a_skill_twice_then_newer_ones(client: AsyncClient, admin: Actor) -> None:
    mona = await bearer_for_new_human(client, admin, "monica")
    data = skill_file("diagrams", "# Diagrams\n", ("scripts/draw.py", "print('hi')"))
    r = await send(client, mona, "preview", data)
    assert r.status_code == 200, r.text
    plan = r.json()
    assert (plan["kind"], plan["name"], plan["version"], plan["imported"]) == (
        "skill",
        "Diagrams",
        3,
        False,
    )
    assert plan["files"] == ["skills/diagrams/SKILL.md", "skills/diagrams/scripts/draw.py"]
    assert plan["items"] == [
        {
            "kind": "skill",
            "ref": "diagrams",
            "name": "Diagrams",
            "action": "create",
            "version": 1,
            "new_tasks": 0,
            "new_cases": 0,
        }
    ]
    assert (await client.get(f"{API}/skills/diagrams")).status_code == 404, "preview writes nothing"

    r = await send(client, mona, "import", data)
    assert item(r) == ("create", 1) and r.json()["imported"] is True
    skill = (await client.get(f"{API}/skills/diagrams")).json()
    assert (skill["description"], skill["when_to_use"]) == ("Draws.", "For diagrams.")
    latest = skill["latest"]
    assert (latest["number"], latest["status"], latest["created_by"]) == (1, "in_review", "monica")
    assert latest["note"] == f"Diagrams v3 · .radicle (Radicle {__version__})"
    assert item(await send(client, mona, "import", data)) == ("unchanged", 1)

    # A newer file replaces the version that still waits; once approved, the next one is v2.
    newer = skill_file("diagrams", "# Diagrams, better\n")
    assert item(await send(client, mona, "import", newer)) == ("update", 1)
    v1 = (await client.get(f"{API}/skills/diagrams/versions/1")).json()
    assert [f["path"] for f in v1["files"]] == ["SKILL.md"] and v1["status"] == "in_review"
    r = await client.post(f"{API}/skills/diagrams/versions/1/approve", headers=admin.headers)
    assert r.status_code == 200, r.text
    assert item(await send(client, mona, "import", newer)) == ("unchanged", 1)
    newest = skill_file("diagrams", "# Diagrams, best\n")
    assert item(await send(client, mona, "preview", newest)) == ("update", 2)
    assert item(await send(client, mona, "import", newest)) == ("update", 2)
    skill = (await client.get(f"{API}/skills/diagrams")).json()
    assert [(v["number"], v["status"]) for v in skill["versions"]] == [
        (2, "in_review"),
        (1, "approved"),
    ]
    assert skill["name"] == "Diagrams", "the skill's name here stays"


async def test_import_a_prompt_for_its_agent_or_another(client: AsyncClient, admin: Actor) -> None:
    await build_bolt(client, admin)  # v1 approved, v2 proposed
    first = (await client.get(f"{API}/agents/bolt/prompt/bundle")).content
    second = (await client.get(f"{API}/agents/bolt/prompt/bundle?version=2")).content
    assert item(await send(client, admin, "import", first)) == ("unchanged", 1)
    assert item(await send(client, admin, "import", second)) == ("unchanged", 2)

    await new_agent(client, admin, "lupa")
    assert item(await send(client, admin, "preview", first, "lupa")) == ("create", 1)
    r = await send(client, admin, "import", first, "@lupa")
    assert item(r) == ("create", 1) and r.json()["items"][0]["ref"] == "lupa"
    assert item(await send(client, admin, "import", first, "lupa")) == ("unchanged", 1)
    assert item(await send(client, admin, "import", second, "lupa")) == ("update", 1)
    versions = (await client.get(f"{API}/agents/lupa/prompt-versions")).json()
    assert [(v["number"], v["status"], v["body"]) for v in versions] == [
        (1, "proposed", "# Bolt\nRun the tests twice.")
    ]
    assert versions[0]["note"] == f"bolt v2 · .radicle (Radicle {__version__})"
    r = await client.post(f"{API}/agents/lupa/prompt-versions/1/approve", headers=admin.headers)
    assert r.status_code == 200, r.text
    assert item(await send(client, admin, "import", first, "lupa")) == ("create", 2)


async def test_import_errors_and_permissions(
    client: AsyncClient, admin: Actor, monkeypatch: pytest.MonkeyPatch
) -> None:
    bolt = await build_bolt(client, admin)
    lupa = await new_agent(client, admin, "lupa")
    prompt = (await client.get(f"{API}/agents/bolt/prompt/bundle")).content

    r = await send(client, admin, "import", prompt, "ghost")
    assert r.status_code == 404 and "Import the agent's .radicle file" in r.json()["detail"]
    r = await send(client, lupa, "import", prompt)
    assert r.status_code == 403 and r.json()["type"].endswith("/not_your_prompt")
    assert item(await send(client, bolt, "preview", prompt)) == ("unchanged", 1)

    r = await send(client, admin, "preview", b"plain text")
    assert r.status_code == 422 and r.json()["type"].endswith("/invalid_bundle")
    empty = bundle_format.pack(
        bundle_format.manifest("skill", "X", 1, [{"kind": "skill", "ref": "x"}]), []
    )
    r = await send(client, admin, "import", empty)
    assert r.status_code == 422 and "not its folder skills/x/" in r.json()["detail"]
    r = await client.post(f"{API}/bundles/import", headers=admin.headers)
    assert r.status_code == 422, "the file is required"
    monkeypatch.setattr(bundle_format, "MAX_BYTES", 100)
    assert (await send(client, admin, "preview", prompt)).status_code == 413

    anonymous = AsyncClient(transport=client._transport, base_url="http://test")
    for step in ("preview", "import"):
        assert (await send(anonymous, None, step, prompt)).status_code == 401
