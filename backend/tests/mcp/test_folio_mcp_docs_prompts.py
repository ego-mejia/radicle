"""What Docs' AI used to do, as MCP prompts (RAD-213). Acceptance: an agent following
summarize_page reads the latest draft and adds the summary to it, and the published page
stays the same until the draft is published."""

import pytest
from httpx import AsyncClient
from mcp.shared.exceptions import MCPError

from tests.conftest import Team
from tests.integration.folio_helpers import API, METADATA, agent_can_write, publish
from tests.mcp.conftest import error_text, folio_mcp, payload

PAGE = "0b9a3f4e-2f6c-4a51-9a8e-1f0c5d7e2a10"
DOCS_ARGS = {
    "ask_your_docs": {"question": "¿Cómo conecto un agente?", "space": "eng"},
    "summarize_page": {"page": PAGE},
    "rewrite_page": {"page": PAGE, "mode": "translate", "language": "English"},
    "review_before_publishing": {"page": PAGE},
    "build_glossary": {"space": "eng"},
}


def _text(result: object) -> str:
    return result.messages[0].content.text  # type: ignore[attr-defined, no-any-return]


async def test_each_docs_prompt_says_what_to_read_and_how_to_save(
    client: AsyncClient, team: Team
) -> None:
    async with folio_mcp(client, team.agent) as folio:
        ask = _text(await folio.get_prompt("ask_your_docs", DOCS_ARGS["ask_your_docs"]))
        assert "¿Cómo conecto un agente?" in ask and 'space "eng"' in ask
        assert "search_docs" in ask and "outside knowledge" in ask
        for name in ("summarize_page", "rewrite_page", "review_before_publishing"):
            text = _text(await folio.get_prompt(name, DOCS_ARGS[name]))
            assert PAGE in text and "draft=true" in text and "update_draft" in text
        rewrite = _text(await folio.get_prompt("rewrite_page", DOCS_ARGS["rewrite_page"]))
        assert "translated to English" in rewrite
        one = {"page": PAGE, "mode": "shorter", "section": "Instalación"}
        assert 'the section "Instalación"' in _text(await folio.get_prompt("rewrite_page", one))
        review = DOCS_ARGS["review_before_publishing"]
        assert "get_metadata_schema" in _text(
            await folio.get_prompt("review_before_publishing", review)
        )


async def test_a_rewrite_mode_that_does_not_exist_is_refused(
    client: AsyncClient, team: Team
) -> None:
    async with folio_mcp(client, team.agent) as folio:
        with pytest.raises(MCPError):
            await folio.get_prompt("rewrite_page", {"page": PAGE, "mode": "louder"})


async def test_get_page_reads_the_draft_only_for_who_can_edit(
    client: AsyncClient, team: Team
) -> None:
    i = team.instance.headers
    await client.post(f"{API}/spaces", headers=i, json={"key": "eng", "name": "Ingeniería"})
    r = await client.post(
        f"{API}/nodes", headers=i, json={"space": "eng", "kind": "page", "title": "Agentes"}
    )
    nid = r.json()["id"]
    await publish(client, team, nid, md="# Agentes\n\nPublicado.")
    body = {"content_md": "# Agentes\n\nBorrador nuevo.", "metadata": METADATA}
    assert (await client.put(f"{API}/nodes/{nid}/draft", headers=i, json=body)).status_code == 200
    async with folio_mcp(client, team.member) as folio:
        published = payload(await folio.call_tool("get_page", {"id": nid}))
        assert published["draft"] is False and "Publicado" in published["content_md"]
        refused = error_text(await folio.call_tool("get_page", {"id": nid, "draft": True}))
        assert "Borrador" not in refused


async def test_acceptance_a_summary_lands_in_the_draft_not_in_the_published_page(
    client: AsyncClient, team: Team
) -> None:
    i = team.instance.headers
    await client.post(f"{API}/spaces", headers=i, json={"key": "eng", "name": "Ingeniería"})
    await agent_can_write(client, team, "eng")
    r = await client.post(
        f"{API}/nodes", headers=i, json={"space": "eng", "kind": "page", "title": "Agentes"}
    )
    nid = r.json()["id"]
    await publish(client, team, nid, md="# Agentes\n\nPublicado.")
    body = {"content_md": "# Agentes\n\nPublicado.\n\nCambio sin publicar.", "metadata": METADATA}
    await client.put(f"{API}/nodes/{nid}/draft", headers=i, json=body)
    async with folio_mcp(client, team.agent) as folio:
        assert "update_draft" in _text(await folio.get_prompt("summarize_page", {"page": nid}))
        draft = payload(await folio.call_tool("get_page", {"id": nid, "draft": True}))
        assert draft["draft"] is True and "Cambio sin publicar" in draft["content_md"]
        summary = "## Resumen\n\n- Cómo conectar un agente.\n\n"
        saved = {"id": nid, "content_md": summary + draft["content_md"]}
        assert not (await folio.call_tool("update_draft", saved)).is_error
        again = payload(await folio.call_tool("get_page", {"id": nid, "draft": True}))
        assert (
            again["content_md"].startswith("## Resumen")
            and "Cambio sin publicar" in again["content_md"]
        )
        published = payload(await folio.call_tool("get_page", {"id": nid}))
        assert "Resumen" not in published["content_md"]


async def test_acceptance_your_client_builds_the_glossary(client: AsyncClient, team: Team) -> None:
    i = team.instance.headers
    await client.post(f"{API}/spaces", headers=i, json={"key": "eng", "name": "Ingeniería"})
    r = await client.post(
        f"{API}/nodes", headers=i, json={"space": "eng", "kind": "page", "title": "Docket"}
    )
    nid = r.json()["id"]
    await publish(client, team, nid, md="# Docket\n\nDocket es el tracker de Radicle.")
    await client.patch(f"{API}/nodes/{nid}/status", headers=i, json={"status": "verified"})
    await agent_can_write(client, team, "eng")
    async with folio_mcp(client, team.agent) as folio:
        prompt = _text(await folio.get_prompt("build_glossary", {"space": "eng"}))
        assert "status = verified" in prompt and "suggest_glossary_terms" in prompt
        found = payload(await folio.call_tool("query_docs", {"rql": "status = verified"}))
        assert [d["id"] for d in found] == [nid]
        terms = [{"term": "Docket", "definition": "El tracker de Radicle.", "source": nid}]
        got = payload(await folio.call_tool("suggest_glossary_terms", {"terms": terms}))
        assert got["suggested"][0]["term"] == "Docket" and got["skipped"] == []
        assert got["suggested"][0]["source"] == "Docket"
        again = payload(await folio.call_tool("suggest_glossary_terms", {"terms": terms}))
        assert again == {"suggested": [], "skipped": ["Docket"]}
        bad = [{"term": "", "definition": "x"}]
        text = error_text(await folio.call_tool("suggest_glossary_terms", {"terms": bad}))
        assert "Term 1" in text
    pending = await client.get(f"{API}/glossary", params={"status": "suggested"}, headers=i)
    assert [t["term"] for t in pending.json()["items"]] == ["Docket"]
