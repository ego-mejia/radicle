"""Folio's `/radicle` commands (Folio 5.4): `/radicle search` in Slack answers as the Radicle
user behind the Slack account."""

import time
from urllib.parse import urlencode

import httpx
import pytest
from httpx import AsyncClient
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from radicle.platform.db.models import IntegrationKind, User
from radicle.platform.services import chat_commands, integrations, safe_fetch
from radicle.platform.services.integrations import IntegrationData
from tests.conftest import Team, run_jobs
from tests.integration.folio_helpers import API, publish

SIGNING = "slack-signing-secret"


@pytest.fixture(autouse=True)
def _slack(monkeypatch: pytest.MonkeyPatch) -> None:
    def answer(request: httpx.Request) -> httpx.Response:
        assert request.url.path == "/api/users.info"
        profile = {"email": "admin@example.com"}
        return httpx.Response(200, json={"ok": True, "user": {"profile": profile}})

    async def resolve(host: str) -> list[str]:
        return ["54.230.1.1"]

    monkeypatch.setattr(safe_fetch, "resolve", resolve)
    monkeypatch.setattr(safe_fetch, "transport", httpx.MockTransport(answer))


async def _slash(client: AsyncClient, db: AsyncSession, team: Team, text: str) -> dict:
    admin = await db.scalar(select(User).where(User.handle == team.instance.handle))
    assert admin is not None
    found = await integrations.list_all(db)
    if not found:
        creds = {"bot_token": "xoxb-1", "signing_secret": SIGNING}
        found = [
            await integrations.create(db, admin, IntegrationData(IntegrationKind.slack, "A", creds))
        ]
    body = urlencode(
        {"user_id": "U1", "text": text, "response_url": "https://hooks.slack.com/commands/1"}
    ).encode()
    ts = str(int(time.time()))
    headers = {
        "X-Slack-Request-Timestamp": ts,
        "X-Slack-Signature": chat_commands.slack_signature(SIGNING, ts, body),
        "Content-Type": "application/x-www-form-urlencoded",
    }
    r = await client.post(
        f"/api/v1/hooks/chat/{found[0].id}/command", content=body, headers=headers
    )
    assert r.status_code == 200, r.text
    return dict(r.json())


async def test_search_gives_the_top_five(client: AsyncClient, db: AsyncSession, team: Team) -> None:
    i = team.instance.headers
    await client.post(f"{API}/spaces", headers=i, json={"key": "docs", "name": "Docs"})
    body = {"space": "docs", "kind": "page", "title": "Conecta un agente a Radicle"}
    nid = (await client.post(f"{API}/nodes", headers=i, json=body)).json()["id"]
    await publish(client, team, nid, md="Crea un agente en Admin y conéctalo con su token.\n")
    await run_jobs(db)
    text = (await _slash(client, db, team, "search agente"))["text"]
    assert text.startswith("• Conecta un agente a Radicle (docs): http://localhost:8000/folio/p/")
    text = (await _slash(client, db, team, "search zzzqqq"))["text"]
    assert text == "Nothing in the docs matches “zzzqqq”."
    # `ask` went away with the docs chat (ADR 0057): the reply lists what there is.
    text = (await _slash(client, db, team, "ask hola"))["text"]
    assert "/radicle search" in text and "/radicle ask" not in text
