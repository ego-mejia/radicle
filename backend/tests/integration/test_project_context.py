"""A project's Context: link, edit and unlink repos, and what each role may do."""

from httpx import AsyncClient

from tests.conftest import Team

API = "/api/v1/projects/PA"
REPO = {
    "name": "radicle",
    "url": "https://github.com/example/radicle",
    "note": "Backend and web app",
    "reads": ["CLAUDE.md", "docs/progress.md", "CLAUDE.md"],
}


async def test_repo_crud_and_context(client: AsyncClient, team: Team) -> None:
    h = team.admin.headers
    r = await client.post(f"{API}/repos", headers=h, json=REPO)
    assert r.status_code == 201, r.text
    assert r.json() == {
        "name": "radicle",
        "url": "https://github.com/example/radicle",
        "default_branch": "main",
        "local_path": None,
        "note": "Backend and web app",
        "reads": ["CLAUDE.md", "docs/progress.md"],
        "position": 0,
    }
    body = {"name": "docs", "url": "git@github.com:example/docs.git", "local_path": "~/code/docs"}
    assert (await client.post(f"{API}/repos", headers=h, json=body)).status_code == 201
    r = await client.patch(
        f"{API}/repos/DOCS", headers=h, json={"default_branch": "develop", "local_path": None}
    )
    assert r.status_code == 200
    assert r.json()["default_branch"] == "develop" and r.json()["local_path"] is None

    r = await client.get(f"{API}/context", headers=team.viewer.headers)
    assert r.status_code == 200
    context = r.json()
    assert context["key"] == "PA" and [x["name"] for x in context["repos"]] == ["radicle", "docs"]
    detail = (await client.get(API, headers=team.member.headers)).json()
    assert [x["name"] for x in detail["repos"]] == ["radicle", "docs"]

    assert (await client.delete(f"{API}/repos/docs", headers=h)).status_code == 204
    r = await client.get(f"{API}/repos", headers=h)
    assert [x["name"] for x in r.json()["items"]] == ["radicle"]


async def test_repo_errors(client: AsyncClient, team: Team) -> None:
    h = team.admin.headers
    await client.post(f"{API}/repos", headers=h, json=REPO)
    r = await client.post(f"{API}/repos", headers=h, json={**REPO, "name": "RADICLE"})
    assert r.status_code == 409 and "already linked" in r.json()["detail"]
    r = await client.post(
        f"{API}/repos", headers=h, json={"name": "x", "url": "https://me:tok@github.com/a/b"}
    )
    assert r.status_code == 422 and r.json()["errors"][0]["field"] == "url"
    assert "never credentials" in r.json()["detail"]
    for field, value in [
        ("url", "not a url"),
        ("default_branch", "../main"),
        ("local_path", "code/app"),
        ("reads", ["../secrets.txt"]),
    ]:
        r = await client.post(f"{API}/repos", headers=h, json={**REPO, "name": "y", field: value})
        assert r.status_code == 422, (field, r.text)
        assert r.json()["errors"][0]["field"] == field
    r = await client.patch(f"{API}/repos/nope", headers=h, json={"note": "x"})
    assert r.status_code == 404
    assert r.json()["detail"] == "Repo 'nope' is not linked to PA."


async def test_repo_permissions(client: AsyncClient, team: Team) -> None:
    await client.post(f"{API}/repos", headers=team.admin.headers, json=REPO)
    for who in (team.member, team.viewer, team.agent):
        r = await client.patch(f"{API}/repos/radicle", headers=who.headers, json={"note": "x"})
        assert r.status_code == 403, r.text
        assert (await client.delete(f"{API}/repos/radicle", headers=who.headers)).status_code == 403
    for path in ("context", "repos"):
        r = await client.get(f"{API}/{path}", headers=team.outsider.headers)
        assert r.status_code == 404


async def test_repo_changes_are_audited(client: AsyncClient, team: Team) -> None:
    h = team.admin.headers
    await client.post(f"{API}/repos", headers=h, json=REPO)
    await client.patch(f"{API}/repos/radicle", headers=h, json={"note": "Only the backend"})
    await client.delete(f"{API}/repos/radicle", headers=h)
    r = await client.get("/api/v1/audit", headers=team.instance.headers)
    entries = [e for e in r.json()["items"] if e["action"].startswith("project.repo_")]
    assert [e["action"] for e in entries] == [
        "project.repo_remove",
        "project.repo_update",
        "project.repo_add",
    ]
    update = entries[1]
    assert update["details"]["before"]["note"] == "Backend and web app"
    assert update["details"]["after"]["note"] == "Only the backend"
