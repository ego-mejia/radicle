"""Exporting a .radicle file (ADR 0054): a skill, a prompt and an agent, never a secret."""

import io
import json
import zipfile

from httpx import AsyncClient, Response

from tests.conftest import Actor, Team, bearer_for_new_human, new_agent, new_ticket
from tests.integration.test_agent_folder import PATHS, build_bolt

API = "/api/v1"
MEDIA = "application/vnd.radicle+zip"


def unzip(r: Response) -> tuple[dict, dict[str, str]]:
    assert r.status_code == 200, r.text
    assert r.headers["content-type"] == MEDIA
    with zipfile.ZipFile(io.BytesIO(r.content)) as zf:
        names = zf.namelist()
        assert names[0] == "manifest.json"
        files = {n: zf.read(n).decode() for n in names}
    return json.loads(files.pop("manifest.json")), files


def filename(r: Response) -> str:
    return r.headers["content-disposition"].removeprefix("attachment; filename=").strip('"')


async def test_export_a_skill(client: AsyncClient, admin: Actor) -> None:
    await build_bolt(client, admin)
    mona = await bearer_for_new_human(client, admin, "monica")
    r = await client.get(f"{API}/skills/diagrams/bundle", headers=mona.headers)
    manifest, files = unzip(r)
    assert filename(r) == "diagrams.radicle"
    assert manifest["format"] == "radicle" and manifest["format_version"] == 1
    assert manifest["radicle_version"] and manifest["exported_at"]
    assert (manifest["kind"], manifest["name"], manifest["version"]) == ("skill", "Diagrams", 1)
    entry = {"kind": "skill", "ref": "diagrams", "name": "Diagrams", "version": 1}
    blank = {"description": "", "when_to_use": ""}
    assert manifest["contents"] == [{**entry, "status": "approved", **blank}]
    assert list(files) == ["skills/diagrams/SKILL.md", "skills/diagrams/scripts/draw.py"]
    assert files["skills/diagrams/scripts/draw.py"] == "print('hi')"

    # The draft is v2; ask for it by number. A skill nobody approved shares its newest.
    manifest, files = unzip(await client.get(f"{API}/skills/diagrams/bundle?version=2"))
    assert manifest["contents"][0]["status"] == "draft"
    assert files == {"skills/diagrams/SKILL.md": "# Unreviewed"}
    manifest, _ = unzip(await client.get(f"{API}/skills/notes/bundle"))
    assert (manifest["version"], manifest["contents"][0]["status"]) == (1, "draft")


async def test_export_a_prompt(client: AsyncClient, admin: Actor) -> None:
    await build_bolt(client, admin)
    r = await client.get(f"{API}/agents/bolt/prompt/bundle")
    manifest, files = unzip(r)
    assert filename(r) == "bolt-prompt-v1.radicle", "the version in use, not the proposal"
    assert (manifest["kind"], manifest["name"], manifest["version"]) == ("prompt", "bolt", 1)
    assert manifest["contents"] == [
        {"kind": "prompt", "ref": "bolt", "name": "bolt", "version": 1, "status": "approved"}
    ]
    assert list(files) == ["prompt/PROMPT.md"]
    assert files["prompt/PROMPT.md"].endswith("# Bolt\nRun the tests.\n")
    r = await client.get(f"{API}/agents/bolt/prompt/bundle?version=2")
    assert filename(r) == "bolt-prompt-v2.radicle"
    assert unzip(r)[1]["prompt/PROMPT.md"].endswith("Run the tests twice.\n")

    # Without an approved version, the newest one.
    lupa = await new_agent(client, admin, "lupa")
    url = f"{API}/agents/lupa/prompt-versions"
    r = await client.post(url, headers=lupa.headers, json={"body": "Review it."})
    assert r.status_code == 201, r.text
    manifest, _ = unzip(await client.get(f"{API}/agents/lupa/prompt/bundle"))
    assert manifest["contents"][0]["status"] == "proposed"


async def test_export_an_agent(client: AsyncClient, admin: Actor) -> None:
    await build_bolt(client, admin)
    r = await client.get(f"{API}/agents/bolt/bundle")
    manifest, files = unzip(r)
    assert filename(r) == "bolt.radicle"
    assert (manifest["kind"], manifest["name"], manifest["version"]) == ("agent", "bolt", 1)
    assert list(files) == PATHS, "the agent's folder as it is"
    kinds = [(c["kind"], c["ref"], c["version"]) for c in manifest["contents"]]
    assert kinds == [("agent", "bolt", 1), ("prompt", "bolt", 1), ("skill", "diagrams", 1)]
    assert json.loads(files["agent.json"])["agent"]["handle"] == "bolt"


async def test_export_errors_and_permissions(client: AsyncClient, admin: Actor) -> None:
    await new_agent(client, admin, "lupa")
    cases = {
        "/agents/ghost/bundle": "agent_not_found",
        "/agents/fernando/bundle": "agent_not_found",
        "/agents/ghost/prompt/bundle": "agent_not_found",
        "/agents/lupa/prompt/bundle": "prompt_version_not_found",
        "/agents/lupa/prompt/bundle?version=3": "prompt_version_not_found",
        "/skills/ghost/bundle": "skill_not_found",
    }
    for path, code in cases.items():
        r = await client.get(API + path, headers=admin.headers)
        assert r.status_code == 404, path
        assert r.json()["type"].endswith(f"/{code}"), path
    r = await client.get(f"{API}/agents/lupa/prompt/bundle")
    assert "Propose one" in r.json()["detail"]
    assert (await client.get(f"{API}/skills/x/bundle?version=0")).status_code == 422
    anonymous = AsyncClient(transport=client._transport, base_url="http://test")
    for path in ("agents/lupa/bundle", "agents/lupa/prompt/bundle", "skills/x/bundle"):
        assert (await anonymous.get(f"{API}/{path}")).status_code == 401, path


async def test_a_file_never_carries_secrets_or_tickets(client: AsyncClient, board: Team) -> None:
    """Tokens, emails and ticket data stay home, even when the agent works on tickets."""
    admin, agent = board.instance, board.agent
    handle = agent.handle
    url = f"{API}/agents/{handle}/prompt-versions"
    r = await client.post(url, headers=agent.headers, json={"body": "Ship the backend."})
    assert r.status_code == 201, r.text
    assert (await client.post(f"{url}/1/approve", headers=admin.headers)).status_code == 200
    files = [{"path": "SKILL.md", "content": "# Deploy\nRun the script."}]
    skill = {"slug": "deploy", "name": "Deploy", "files": files}
    assert (await client.post(f"{API}/skills", headers=agent.headers, json=skill)).is_success
    for step, who in (("submit", agent), ("approve", admin)):
        r = await client.post(f"{API}/skills/deploy/versions/1/{step}", headers=who.headers)
        assert r.status_code == 200, r.text
    r = await client.put(f"{API}/skills/deploy/agents/{handle}", headers=admin.headers)
    assert r.status_code == 200, r.text
    ticket = await new_ticket(client, board.member, title="Moonbase pricing", assignee=handle)
    r = await client.post(
        f"{API}/tickets/{ticket['key']}/comments",
        headers=board.member.headers,
        json={"body_md": "Ask Monica about the moonbase."},
    )
    assert r.status_code == 201, r.text

    token = agent.headers["Authorization"].removeprefix("Bearer ")
    secrets = [token, token[:8], "@example.com", "Moonbase", "moonbase", ticket["key"]]
    for path in (
        f"agents/{handle}/bundle",
        f"agents/{handle}/prompt/bundle",
        "skills/deploy/bundle",
    ):
        manifest, contents = unzip(await client.get(f"{API}/{path}", headers=admin.headers))
        text = json.dumps(manifest) + "".join(contents.values())
        assert "Ship the backend." in text or "Run the script." in text, path
        for secret in secrets:
            assert secret not in text, (path, secret)


async def test_a_skill_holding_a_key_is_not_shared(client: AsyncClient, admin: Actor) -> None:
    key = "sk-ant-" + "x" * 30  # built here so no scanner mistakes the test for a leak
    files = [{"path": "SKILL.md", "content": "# Call"}, {"path": "env.md", "content": key}]
    skill = {"slug": "call", "name": "Call", "files": files}
    assert (await client.post(f"{API}/skills", headers=admin.headers, json=skill)).is_success
    r = await client.get(f"{API}/skills/call/bundle", headers=admin.headers)
    assert r.status_code == 422
    problem = r.json()
    assert problem["type"].endswith("/bundle_has_secret")
    assert "skills/call/env.md" in problem["detail"] and "Anthropic key" in problem["detail"]
