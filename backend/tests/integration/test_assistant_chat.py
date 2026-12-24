"""Radi answers from the usage guide, with its tours. No language model takes part (ADR 0052)."""

import pytest
from httpx import AsyncClient

from radicle.docket.api.assistant import chat_limiter
from tests.conftest import Team

API = "/api/v1"


def ask(text: str, language: str = "en") -> dict:
    return {"messages": [{"role": "user", "content": text}], "language": language}


@pytest.fixture(autouse=True)
def _fresh_limits() -> None:
    chat_limiter.reset()


async def test_radi_answers_from_the_guide(client: AsyncClient, board: Team) -> None:
    async def answer(text: str, language: str = "en") -> dict:
        body = ask(text, language)
        r = await client.post(f"{API}/assistant/chat", headers=board.member.headers, json=body)
        assert r.status_code == 200, r.text
        return r.json()

    body = await answer("How do I create a project?")
    assert set(body) == {"answer", "sources", "tour"}
    assert body["sources"][0] == "Create a project"
    assert body["answer"].startswith("**Create a project**") and "Create project" in body["answer"]
    # The guide offers a ready-made tour, which waits for "Show me".
    assert body["tour"][0] == {
        "target": "nav.projects",
        "action": "click",
        "page": "/",
        "text": "Projects live here.",
    }
    assert (await answer("¿Cómo creo un proyecto?", "es"))["sources"][0] == "Crear un proyecto"
    lost = await answer("zzz qqq")
    assert lost["sources"] == [] and "could not find" in lost["answer"]
    assert "What else" in (await answer("n"))["answer"]


async def test_the_model_settings_are_gone(client: AsyncClient, board: Team) -> None:
    h = board.instance.headers
    assert (await client.get(f"{API}/admin/assistant", headers=h)).status_code == 404


async def test_validation_auth_and_rate_limit(client: AsyncClient, board: Team) -> None:
    h = board.member.headers
    bad = {"messages": [{"role": "assistant", "content": "hello"}]}
    assert (await client.post(f"{API}/assistant/chat", headers=h, json=bad)).status_code == 422
    assert (
        await client.post(f"{API}/assistant/chat", headers=h, json={"messages": []})
    ).status_code == 422
    anonymous = AsyncClient(transport=client._transport, base_url="http://test")
    assert (await anonymous.post(f"{API}/assistant/chat", json=ask("hi"))).status_code == 401
    codes = [
        (await client.post(f"{API}/assistant/chat", headers=h, json=ask("board"))).status_code
        for _ in range(21)
    ]
    assert codes[:20] == [200] * 20 and codes[20] == 429
