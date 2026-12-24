"""An agent exported as an ICM folder (ADR 0052): JSON listing and zip."""

import io
import json
import zipfile

from httpx import AsyncClient, Response

from tests.conftest import Actor, bearer_for_new_human, new_agent

API = "/api/v1"
SKILL_MD = "---\nname: diagrams\n---\n# Diagrams\n"
FILES = [
    {"path": "scripts/draw.py", "content": "print('hi')"},
    {"path": "SKILL.md", "content": SKILL_MD},
]
PATHS = [
    "AGENTS.md",
    "CLAUDE.md",
    "CONTEXT.md",
    "prompt/PROMPT.md",
    "prompt/versions/v01.md",
    "prompt/versions/v02.md",
    "skills/diagrams/SKILL.md",
    "skills/diagrams/scripts/draw.py",
    "permissions.md",
    "tasks.md",
    "evals/cases.md",
    "agent.json",
]


def _ok(r: Response) -> None:
    assert r.status_code in (200, 201), r.text


async def build_bolt(client: AsyncClient, admin: Actor) -> Actor:
    """bolt with an approved prompt and a proposed one, a task, an eval case, an approved
    skill (with a newer draft) and an assigned skill nobody approved yet."""
    bolt = await new_agent(client, admin, "bolt")
    url = f"{API}/agents/bolt/prompt-versions"
    first = {"body": "# Bolt\nRun the tests.", "note": "First"}
    _ok(await client.post(url, headers=bolt.headers, json=first))
    _ok(await client.post(f"{url}/1/approve", headers=admin.headers))
    second = {"body": "# Bolt\nRun the tests twice.", "note": "Twice"}
    _ok(await client.post(url, headers=bolt.headers, json=second))
    task = {"trigger": "Every morning | early", "action": "Check main"}
    _ok(await client.post(f"{API}/agents/bolt/tasks", headers=admin.headers, json=task))
    case = {"name": "Tests fail", "input": "PA-4: tests fail", "expected": "Names the test"}
    _ok(await client.post(f"{API}/agents/bolt/eval-cases", headers=bolt.headers, json=case))

    skill = {"slug": "diagrams", "name": "Diagrams", "files": FILES}
    _ok(await client.post(f"{API}/skills", headers=bolt.headers, json=skill))
    _ok(await client.post(f"{API}/skills/diagrams/versions/1/submit", headers=bolt.headers))
    _ok(await client.post(f"{API}/skills/diagrams/versions/1/approve", headers=admin.headers))
    draft = [{"path": "SKILL.md", "content": "# Unreviewed"}]
    _ok(
        await client.post(
            f"{API}/skills/diagrams/versions", headers=bolt.headers, json={"files": draft}
        )
    )
    notes = {"slug": "notes", "name": "Notes", "files": [{"path": "SKILL.md", "content": "x"}]}
    _ok(await client.post(f"{API}/skills", headers=bolt.headers, json=notes))
    for slug in ("notes", "diagrams"):
        _ok(await client.put(f"{API}/skills/{slug}/agents/bolt", headers=admin.headers))
    return bolt


async def test_export_an_agent_as_a_folder(client: AsyncClient, admin: Actor) -> None:
    bolt = await build_bolt(client, admin)
    mona = await bearer_for_new_human(client, admin, "monica")
    r = await client.get(f"{API}/agents/bolt/folder", headers=mona.headers)
    assert r.status_code == 200, r.text
    folder = r.json()
    assert folder["root"] == "bolt"
    assert [f["path"] for f in folder["files"]] == PATHS
    files = {f["path"]: f["content"] for f in folder["files"]}

    assert files["AGENTS.md"].startswith("# @bolt: bolt")
    assert "never runs you" in files["AGENTS.md"] and "(v1)" in files["AGENTS.md"]
    assert files["CLAUDE.md"].startswith("Read `AGENTS.md`")
    context = files["CONTEXT.md"]
    assert all(f"## {s}" in context for s in ("Reads", "Does", "Writes", "Check"))
    assert "`skills/diagrams/`: Diagrams, v1." in context and "Notes: none approved" in context
    prompt = files["prompt/PROMPT.md"]
    assert prompt.endswith("# Bolt\nRun the tests.\n")
    assert 'status: "approved"' in prompt and 'decided_by: "fernando"' in prompt
    assert 'status: "proposed"' in files["prompt/versions/v02.md"]
    skill = files["skills/diagrams/SKILL.md"]
    assert skill == SKILL_MD.rstrip(), "the approved version, not the draft"
    assert "Every MCP tool." in files["permissions.md"]
    assert "| Every morning \\| early | Check main | on |" in files["tasks.md"]
    evals = files["evals/cases.md"]
    assert "## Tests fail" in evals and "Names the test" in evals

    manifest = json.loads(files["agent.json"])
    assert manifest["format"] == "radicle-agent" and manifest["format_version"] == 1
    assert manifest["agent"]["handle"] == "bolt" and manifest["agent"]["mcp_tools"] is None
    assert manifest["prompt"]["in_use"] == 1
    assert [v["status"] for v in manifest["prompt"]["versions"]] == ["approved", "proposed"]
    blank = {"description": "", "when_to_use": ""}
    assert manifest["skills"] == [
        {"slug": "diagrams", "name": "Diagrams", **blank, "version": 1},
        {"slug": "notes", "name": "Notes", **blank, "version": None},
    ]
    token = bolt.headers["Authorization"].removeprefix("Bearer ")
    assert token not in r.text, "the export never carries a token"


async def test_download_the_folder_as_a_zip(client: AsyncClient, admin: Actor) -> None:
    await build_bolt(client, admin)
    listed = (await client.get(f"{API}/agents/bolt/folder", headers=admin.headers)).json()
    r = await client.get(f"{API}/agents/bolt/folder.zip", headers=admin.headers)
    assert r.status_code == 200, r.text
    assert r.headers["content-type"] == "application/zip"
    assert r.headers["content-disposition"] == 'attachment; filename="bolt.zip"'
    with zipfile.ZipFile(io.BytesIO(r.content)) as zf:
        assert zf.namelist() == [f"bolt/{p}" for p in PATHS]
        for f in listed["files"]:
            if f["path"] != "agent.json":  # exported_at moves between the two calls
                assert zf.read(f"bolt/{f['path']}").decode() == f["content"]


async def test_a_new_agent_exports_an_empty_folder(client: AsyncClient, admin: Actor) -> None:
    await new_agent(client, admin, "lupa")
    r = await client.get(f"{API}/agents/lupa/folder", headers=admin.headers)
    files = {f["path"]: f["content"] for f in r.json()["files"]}
    assert list(files) == [p for p in PATHS if "/v0" not in p and "skills/" not in p]
    assert files["prompt/PROMPT.md"].startswith("# No approved prompt yet")
    assert "None yet." in files["tasks.md"] and "No cases yet." in files["evals/cases.md"]
    assert "- None assigned yet." in files["CONTEXT.md"]


async def test_export_errors(client: AsyncClient, admin: Actor) -> None:
    for path in ("ghost/folder", "ghost/folder.zip", "fernando/folder"):
        r = await client.get(f"{API}/agents/{path}", headers=admin.headers)
        assert r.status_code == 404, path
        assert r.json()["type"].endswith("/agent_not_found"), "a person is not an agent"


async def test_export_needs_a_signed_in_principal(client: AsyncClient, admin: Actor) -> None:
    await new_agent(client, admin, "bolt")
    anonymous = AsyncClient(transport=client._transport, base_url="http://test")
    for path in ("folder", "folder.zip"):
        assert (await anonymous.get(f"{API}/agents/bolt/{path}")).status_code == 401
