from datetime import timedelta

import pytest
from httpx import AsyncClient
from sqlalchemy import select, text
from sqlalchemy.exc import DBAPIError
from sqlalchemy.ext.asyncio import AsyncSession

from radicle.docket.db.models import AuditEntry, utcnow
from radicle.platform.config import get_settings
from radicle.platform.db.models import AuditApp
from radicle.platform.services import audit
from tests.conftest import (
    ADMIN_PASSWORD,
    Team,
    make_project,
    new_ticket,
    patch_ticket,
    run_jobs,
)
from tests.fake_github import FIRST, FakeGitHub
from tests.fake_github_api import TOKEN, FakeGitHubAPI
from tests.folio_import_fixtures import zipped
from tests.integration.folio_helpers import agent_can_write, agent_submits, publish
from tests.integration.plugin_helpers import manifest, test_hook

__all__ = ["test_hook"]

API = "/api/v1"


async def logged(client: AsyncClient, team: Team, **params: object) -> list[dict]:
    r = await client.get(f"{API}/audit", headers=team.instance.headers, params=params)
    assert r.status_code == 200, r.text
    return r.json()["items"]


@pytest.fixture(autouse=True)
def github(monkeypatch: pytest.MonkeyPatch) -> None:
    """The skill packages and a project's repos answer from a GitHub of the tests."""
    FakeGitHub().install(monkeypatch)
    FakeGitHubAPI().install(monkeypatch).commit("feat/card", "feat: pay by card")


async def every_action(client: AsyncClient, db: AsyncSession, team: Team) -> None:
    """Run each action of the catalog once, through the API."""
    i, a = team.instance.headers, team.admin.headers
    other = AsyncClient(transport=client._transport, base_url="http://test")
    await other.post(f"{API}/auth/login", json={"email": "admin@example.com", "password": "bad"})
    await other.post(
        f"{API}/auth/login", json={"email": "admin@example.com", "password": ADMIN_PASSWORD}
    )
    await client.post(
        f"{API}/users",
        headers=i,
        json={
            "handle": "nora",
            "display_name": "Nora",
            "email": "nora@example.com",
            "password": "temporary-pass",
        },
    )
    r = await client.post(f"{API}/users/nora/invite", headers=i)
    await other.post(
        f"{API}/invites/{r.json()['url'].rsplit('/', 1)[1]}", json={"password": "huerto-2026"}
    )
    await client.patch(f"{API}/users/nora", headers=i, json={"display_name": "Nora R."})
    await client.patch(f"{API}/users/nora", headers=i, json={"is_instance_admin": True})
    await client.patch(f"{API}/users/nora", headers=i, json={"is_active": False})
    token = (await client.post(f"{API}/me/tokens", headers=i, json={"name": "t"})).json()
    await client.delete(f"{API}/me/tokens/{token['id']}", headers=i)
    await client.post(f"{API}/agents", headers=i, json={"handle": "bot", "display_name": "Bot"})
    await client.patch(f"{API}/users/bot", headers=i, json={"display_name": "Bot 2"})
    await client.patch(f"{API}/agents/bot", headers=i, json={"role": "Backend"})
    task = await client.post(
        f"{API}/agents/bot/tasks", headers=i, json={"trigger": "Daily", "action": "Check main"}
    )
    task_url = f"{API}/agents/bot/tasks/{task.json()['id']}"
    await client.patch(task_url, headers=i, json={"enabled": False})
    await client.delete(task_url, headers=i)
    for _ in range(2):
        await client.post(f"{API}/agents/bot/prompt-versions", headers=i, json={"body": "Brief."})
    await client.post(f"{API}/agents/bot/prompt-versions/1/approve", headers=i)
    await client.post(f"{API}/agents/bot/prompt-versions/2/reject", headers=i)
    case = await client.post(
        f"{API}/agents/bot/eval-cases", headers=i, json={"name": "Tests", "input": "Fix it"}
    )
    run = {"results": [{"case_id": case.json()["id"], "passed": True}]}
    await client.post(f"{API}/agents/bot/prompt-versions/1/eval-results", headers=i, json=run)
    await client.delete(f"{API}/agents/bot/eval-cases/{case.json()['id']}", headers=i)
    files = [{"path": "SKILL.md", "content": "# Diagrams"}]
    await client.post(
        f"{API}/skills", headers=i, json={"slug": "diagrams", "name": "Diagrams", "files": files}
    )
    await client.post(f"{API}/skills/diagrams/versions", headers=i, json={"files": files})
    v1 = f"{API}/skills/diagrams/versions/1"
    await client.post(f"{v1}/test-results", headers=i, json={"passed": 1, "total": 1})
    await client.post(f"{v1}/submit", headers=i)
    await client.post(f"{v1}/approve", headers=i)
    await client.post(f"{API}/skills/diagrams/versions", headers=i, json={"files": files})
    await client.post(f"{API}/skills/diagrams/versions/2/submit", headers=i)
    await client.post(f"{API}/skills/diagrams/versions/2/reject", headers=i)
    await client.put(f"{API}/skills/diagrams/agents/bot", headers=i)
    await client.delete(f"{API}/skills/diagrams/agents/bot", headers=i)
    await client.put(f"{API}/skills/diagrams/allowed", headers=i, json={"allowed": False})
    await client.put(f"{API}/skills/diagrams/allowed", headers=i, json={"allowed": True})
    await client.post(f"{API}/skill-packs/tools/install", headers=i, json={})
    await client.post(f"{API}/skill-packs/tools/update", headers=i, json={"commit": FIRST})
    await client.delete(f"{API}/skill-packs/tools", headers=i)
    linked = await client.post(f"{API}/skill-packs", headers=i, json={"url": "monica/tools"})
    await client.delete(f"{API}/skill-packs/{linked.json()['id']}/link", headers=i)
    shared = (await client.get(f"{API}/skills/diagrams/bundle", headers=i)).content
    await client.post(f"{API}/bundles/import", headers=i, files={"file": ("d.radicle", shared)})
    flow = {"start": "a", "stages": [{"key": "a", "name": "A", "role": "Mónica"}]}
    body = {"slug": "ship", "name": "Ship", "definition": flow}
    await client.post(f"{API}/flows", headers=i, json=body)
    await client.post(f"{API}/flows/ship/versions", headers=i, json={"definition": flow})
    await client.post(f"{API}/flows/ship/versions/1/publish", headers=i)
    by_hand = {"kind": "manual"}
    await client.put(f"{API}/flows/ship/trigger?project=PA", headers=i, json=by_hand)
    plan = await client.post(f"{API}/planning/views", headers=i, json={"name": "Plan Q1"})
    plan_link = f"{API}/planning/views/{plan.json()['id']}/link"
    await client.post(plan_link, headers=i)
    await client.delete(plan_link, headers=i)
    await make_project(client, team.instance, "PZ")
    await client.patch(f"{API}/projects/PA", headers=a, json={"name": "Proyecto A"})
    await client.post(f"{API}/projects/PZ/archive", headers=i)
    await client.post(f"{API}/projects/PZ/unarchive", headers=i)
    await client.put(f"{API}/projects/PA/members/olga", headers=a, json={"role": "viewer"})
    await client.put(f"{API}/projects/PA/members/olga", headers=a, json={"role": "member"})
    await client.delete(f"{API}/projects/PA/members/olga", headers=a)
    await client.post(f"{API}/groups", headers=i, json={"name": "legal"})
    await client.patch(f"{API}/groups/legal", headers=i, json={"description": "Abogados"})
    await client.put(f"{API}/groups/legal/members/luis", headers=i)
    await client.delete(f"{API}/groups/legal/members/luis", headers=i)
    await client.put(f"{API}/projects/PA/group-roles/legal", headers=a, json={"role": "member"})
    await client.delete(f"{API}/projects/PA/group-roles/legal", headers=a)
    await client.delete(f"{API}/groups/legal", headers=i)
    grant = await client.post(
        f"{API}/folio/admin/grants",
        headers=i,
        json={"grantee_type": "user", "grantee": "luis", "role": "creator"},
    )
    await client.delete(f"{API}/folio/admin/grants/{grant.json()['id']}", headers=i)
    await client.post(f"{API}/folio/spaces", headers=i, json={"key": "audit", "name": "Audit"})
    await client.put(
        f"{API}/folio/spaces/audit/grants",
        headers=i,
        json={
            "grants": [{"grantee_type": "user", "grantee": "fernando", "permissions": ["admin"]}]
        },
    )
    await agent_can_write(client, team, "audit")
    good = await agent_submits(client, team, "audit", "Bueno")
    bad = await agent_submits(client, team, "audit", "Malo")
    await client.post(f"{API}/folio/submissions/{good['id']}/approve", headers=i, json={})
    await client.post(
        f"{API}/folio/submissions/{bad['id']}/reject", headers=i, json={"comment": "No"}
    )
    await client.put(
        f"{API}/projects/PA/permissions", headers=a, json={"member": {"ticket.delete": True}}
    )
    level = (
        await client.post(f"{API}/projects/PA/security-levels", headers=a, json={"name": "Privado"})
    ).json()
    await client.patch(f"{API}/security-levels/{level['id']}", headers=a, json={"name": "Priv"})
    await new_ticket(client, team.member)
    await patch_ticket(client, team.admin, "PA-1", security_level="Priv")
    await patch_ticket(client, team.admin, "PA-1", security_level=None)
    await client.delete(f"{API}/security-levels/{level['id']}", headers=a)
    templates = (await client.get(f"{API}/templates", headers=i)).json()["items"]
    await client.patch(
        f"{API}/templates/{templates[0]['id']}", headers=i, json={"description_md": "Default"}
    )
    await client.post(f"{API}/projects/PA/detach", headers=i)
    project = (await client.get(f"{API}/projects/PA", headers=i)).json()
    wf = next(w for w in project["workflows"] if w["type"] == "task")
    workflow = {
        "statuses": [
            {k: s[k] for k in ("ref", "name", "category", "is_initial")} for s in wf["statuses"]
        ],
        "transitions": [
            {
                "ref": t["ref"],
                "name": t["name"],
                "from": t["from_ref"],
                "to": t["to_ref"],
                "allowed_resolutions": t["allowed_resolutions"],
                "rules": [],
            }
            for t in wf["transitions"]
        ],
    }
    r = await client.put(
        f"{API}/projects/PA/workflows/task", headers=i, json={"workflow": workflow}
    )
    assert r.status_code == 200, r.text
    await client.put(f"{API}/projects/PA/settings", headers=a, json={"blocked_policy": "enforce"})
    await client.put(f"{API}/projects/PA/inbox-settings", headers=a, json={"enabled": True})
    sso = (
        await client.post(
            f"{API}/admin/sso-providers",
            headers=i,
            json={
                "name": "Google",
                "issuer_url": "https://accounts.google.com",
                "client_id": "x",
                "client_secret": "y",
            },
        )
    ).json()
    await client.patch(f"{API}/admin/sso-providers/{sso['id']}", headers=i, json={"enabled": False})
    await client.patch(f"{API}/admin/settings", headers=i, json={"password_login_enabled": True})
    hook = {"name": "CI", "url": "https://93.184.216.34/hook"}
    hook_id = (await client.post(f"{API}/webhooks", headers=i, json=hook)).json()["id"]
    await client.put(f"{API}/webhooks/{hook_id}", headers=i, json=hook | {"active": False})
    await client.delete(f"{API}/webhooks/{hook_id}", headers=i)
    slack = {
        "kind": "slack",
        "name": "Acme",
        "credentials": {"bot_token": "xoxb-1", "signing_secret": "s"},
    }
    chat_id = (await client.post(f"{API}/integrations", headers=i, json=slack)).json()["id"]
    await client.put(f"{API}/integrations/{chat_id}", headers=i, json=slack | {"credentials": None})
    await client.delete(f"{API}/integrations/{chat_id}", headers=i)
    rule = {
        "name": "R",
        "trigger": {"type": "event", "event": "page.published"},
        "actions": [{"type": "notify_person", "handle": "ana"}],
    }
    rule_id = (await client.post(f"{API}/automation/rules", headers=i, json=rule)).json()["id"]
    await client.put(f"{API}/automation/rules/{rule_id}", headers=i, json=rule | {"name": "R2"})
    await client.delete(f"{API}/automation/rules/{rule_id}", headers=i)
    page = (
        await client.post(
            f"{API}/folio/nodes", headers=i, json={"space": "audit", "kind": "page", "title": "G"}
        )
    ).json()["id"]
    await publish(client, team, page)
    view = {"view": [{"grantee_type": "user", "grantee": team.instance.handle}]}
    plan = {"changes": [{"action": "rename", "page": page, "title": "G2", "reason": "Clearer"}]}
    r = await client.post(f"{API}/folio/spaces/audit/cleanups", headers=i, json=plan)
    url = f"{API}/folio/cleanups/{r.json()['id']}"
    await client.post(f"{url}/apply", headers=i, json={"changes": [0]})
    await client.post(f"{url}/undo", headers=i)
    await client.put(f"{API}/folio/nodes/{page}/restrictions", headers=i, json=view)
    await client.put(f"{API}/folio/nodes/{page}/restrictions", headers=i, json={"view": []})
    link = (await client.post(f"{API}/folio/public-links", headers=i, json={"node": page})).json()
    await client.delete(f"{API}/folio/public-links/{link['id']}", headers=i)
    await client.post(f"{API}/folio/exports", headers=i, json={"node": page, "format": "markdown"})
    upload = {"file": ("ENG.zip", zipped("confluence"))}
    made = (
        await client.post(
            f"{API}/folio/imports",
            headers=i,
            files=upload,
            data={"source": "confluence", "space": "audit"},
        )
    ).json()
    await client.post(f"{API}/folio/imports/{made['id']}/dry-run", headers=i, json={})
    await client.post(f"{API}/folio/imports/{made['id']}/run", headers=i)
    await run_jobs(db)
    await client.post(f"{API}/admin/plugins", headers=i, json={"manifest": manifest()})
    await client.patch(f"{API}/admin/plugins/acme.widgets", headers=i, json={"enabled": False})
    await client.delete(f"{API}/admin/plugins/acme.widgets", headers=i)
    await client.post(
        f"{API}/tickets/bulk",
        headers=team.member.headers,
        json={"keys": ["PA-1"], "operations": [{"op": "add_tag", "tag": "x"}]},
    )
    await client.delete(f"{API}/tickets/PA-1", headers=a)
    await client.post(f"{API}/tickets/PA-1/restore", headers=a)
    await client.post(f"{API}/projects/PZ/areas", headers=i, json={"name": "Backend"})
    repo = {"name": "app", "url": "https://github.com/example/app"}
    await client.post(f"{API}/projects/PZ/repos", headers=i, json=repo)
    await client.patch(f"{API}/projects/PZ/repos/app", headers=i, json={"note": "Web app"})
    await client.delete(f"{API}/projects/PZ/repos/app", headers=i)
    shop = {"name": "shop", "url": "https://github.com/monica/shop"}
    await client.post(f"{API}/projects/PA/repos", headers=a, json=shop)
    on_github = f"{API}/projects/PA/repos/shop/github"
    await client.put(on_github, headers=a, json={"token": TOKEN})
    await client.patch(on_github, headers=a, json={"issues_to_inbox": False})
    with pytest.MonkeyPatch.context() as reachable:
        reachable.setattr(get_settings(), "base_url", "https://radicle.example.com")
        await client.post(f"{on_github}/webhook", headers=a)
    await client.post(f"{API}/tickets/PA-1/github/issues", headers=a, json={"repo": "shop"})
    for action in ("update", "pull"):
        body = {"branch": "feat/card"}
        await client.post(f"{API}/projects/PA/branches/{action}", headers=a, json=body)
    await client.delete(on_github, headers=a)
    tags = {"entries": [{"tag": "quick-fix"}]}
    await client.put(f"{API}/projects/PZ/tag-catalog", headers=i, json=tags)
    r = await client.post(f"{API}/tickets/PA-1/move", headers=i, json={"target_project": "PZ"})
    assert r.status_code == 200, r.text


async def test_every_action_of_the_catalog_is_logged(
    client: AsyncClient, db: AsyncSession, board: Team, test_hook: None
) -> None:
    await every_action(client, db, board)
    entries = []
    cursor = None
    while True:
        params = {"cursor": cursor} if cursor else {}
        r = await client.get(f"{API}/audit", headers=board.instance.headers, params=params)
        entries += r.json()["items"]
        cursor = r.json()["next_cursor"]
        if not cursor:
            break
    # Only the Mac app has a door to its network: test_local_network.py.
    assert set(audit.ACTIONS) - {e["action"] for e in entries} == {"desktop.network"}
    by_action = {e["action"]: e for e in entries}
    change = by_action["project.update"]
    assert change["details"]["before"]["name"] == "ProyectoA"
    assert change["details"]["after"]["name"] == "Proyecto A"
    assert change["actor"] == "ana" and change["project"] == "PA"
    assert change["ip"] == "10.0.0.1"
    assert by_action["user.login_failed"]["actor"] is None
    sso = by_action["sso.create"]
    assert (
        "client_secret" not in str(sso["details"]) and sso["details"]["after"]["name"] == "Google"
    )


async def test_filters_csv_and_project_admins(
    client: AsyncClient, db: AsyncSession, board: Team, test_hook: None
) -> None:
    await every_action(client, db, board)
    logins = await logged(client, board, action="user")
    assert logins and all(e["action"].startswith("user.") for e in logins)
    mine = await logged(client, board, actor="ana", project="PA")
    assert mine and all(e["project"] == "PA" for e in mine)
    r = await client.get(
        f"{API}/audit.csv", headers=board.instance.headers, params={"action": "group"}
    )
    assert r.headers["content-type"].startswith("text/csv")
    lines = r.text.strip().splitlines()
    assert lines[0].startswith("id,created_at,actor") and len(lines) > 3
    # A project admin sees only their projects' entries; others get 403.
    r = await client.get(f"{API}/audit", headers=board.admin.headers)
    assert r.status_code == 200 and r.json()["items"]
    assert {e["project"] for e in r.json()["items"]} == {"PA"}
    r = await client.get(f"{API}/audit", headers=board.member.headers)
    assert r.status_code == 403


async def test_the_log_cannot_be_changed(
    client: AsyncClient, db: AsyncSession, board: Team
) -> None:
    entry = await db.scalar(select(AuditEntry).limit(1))
    assert entry is not None
    for statement in (
        "UPDATE audit_log SET action = 'x'",
        "DELETE FROM audit_log",
        "TRUNCATE audit_log",
    ):
        with pytest.raises(DBAPIError, match="append-only"):
            async with db.begin_nested():
                await db.execute(text(statement))


async def test_retention_removes_only_expired(
    client: AsyncClient, db: AsyncSession, board: Team
) -> None:
    db.add(
        AuditEntry(
            actor_kind="system",
            action="user.login",
            target_type="user",
            details={},
            created_at=utcnow() - timedelta(days=800),
        )
    )
    db.add(
        AuditEntry(
            actor_kind="system",
            action="user.login",
            target_type="user",
            details={},
            created_at=utcnow() - timedelta(days=700),
        )
    )
    await db.flush()
    before = len((await db.scalars(select(AuditEntry))).all())
    assert await audit.purge(db) == 1
    assert len((await db.scalars(select(AuditEntry))).all()) == before - 1
    # Back to the normal role: deleting is refused again.
    with pytest.raises(DBAPIError, match="append-only"):
        async with db.begin_nested():
            await db.execute(text("DELETE FROM audit_log"))


async def test_each_entry_names_its_app(client: AsyncClient, board: Team) -> None:
    await client.post(f"{API}/groups", headers=board.instance.headers, json={"name": "docs"})
    await client.patch(f"{API}/projects/PA", headers=board.admin.headers, json={"name": "PA 2"})
    apps = {e["action"]: e["app"] for e in await logged(client, board)}
    assert apps["group.create"] == "platform"
    assert apps["user.login"] == "platform"
    assert apps["project.update"] == "docket"


async def test_record_takes_an_explicit_app(db: AsyncSession, board: Team) -> None:
    entry = audit.record(db, None, "settings.change", target_type="ai", app=AuditApp.folio)
    await db.flush()
    assert entry.app == AuditApp.folio
