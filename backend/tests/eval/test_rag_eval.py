"""Search evaluation (Folio 4.5): 50 questions over the test docs in rag_corpus.py, asked the
way people ask them.

recall@3: the page that answers the question is among the first 3 results of `search_docs`,
which is what a client reads to answer from the docs (ADR 0057). Text search only: a local
search model would need a download, which the tests never do.
"""

import pytest
from httpx import AsyncClient
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from radicle.folio.services import search
from radicle.platform.db.models import User
from tests.conftest import Team, run_jobs
from tests.eval.rag_corpus import DOCS, QUESTIONS
from tests.integration.folio_helpers import API, METADATA

RECALL_AT_3 = 0.95


@pytest.fixture
async def corpus(client: AsyncClient, db: AsyncSession, team: Team) -> None:
    i = team.instance.headers
    await client.post(f"{API}/spaces", headers=i, json={"key": "docs", "name": "Docs"})
    for title, md in DOCS.items():
        r = await client.post(
            f"{API}/nodes", headers=i, json={"space": "docs", "kind": "page", "title": title}
        )
        nid = r.json()["id"]
        meta = METADATA | {"description": f"Documento interno del equipo: {title.lower()}."}
        await client.put(
            f"{API}/nodes/{nid}/draft", headers=i, json={"content_md": md, "metadata": meta}
        )
        r = await client.post(f"{API}/nodes/{nid}/publish", headers=i, json={})
        assert r.status_code == 201, r.text
    await run_jobs(db)


async def test_search_finds_the_page_that_answers(
    db: AsyncSession, team: Team, corpus: None
) -> None:
    assert len(QUESTIONS) == 50
    member = await db.scalar(select(User).where(User.handle == team.member.handle))
    assert member is not None
    misses = []
    for question, page, _ in QUESTIONS:
        hits = await search.search(db, member, question, limit=3)
        if page not in [h.title for h in hits]:
            misses.append(question)
    recall = 1 - len(misses) / len(QUESTIONS)
    print(f"\nrecall@3 = {recall:.2f}")
    assert recall >= RECALL_AT_3, f"recall@3 {recall:.2f} < {RECALL_AT_3}; missed: {misses}"
