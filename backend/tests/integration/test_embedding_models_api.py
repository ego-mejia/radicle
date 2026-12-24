"""Admin, search models (RAD-203): list, download, use, try and delete a local model.
Only instance admins; the model is a fake and nothing downloads."""

from pathlib import Path

import pytest
from httpx import AsyncClient
from sqlalchemy import select, text
from sqlalchemy.ext.asyncio import AsyncSession

from radicle.platform.db.models import AuditEntry, EmbeddingModel
from radicle.platform.services import embeddings
from tests.conftest import Team
from tests.fake_embedder import fake_models

API = "/api/v1/admin/embeddings"
SMALL = embeddings.DEFAULT_MODEL


@pytest.fixture(autouse=True)
def _fake(monkeypatch: pytest.MonkeyPatch, tmp_path: Path):  # type: ignore[no-untyped-def]
    monkeypatch.setattr(embeddings, "on_switch", [])
    monkeypatch.setattr(embeddings, "coverage", [])
    with fake_models(monkeypatch, tmp_path):
        yield


async def test_download_use_try_and_delete(
    client: AsyncClient, db: AsyncSession, board: Team
) -> None:
    i = board.instance.headers
    r = await client.get(API, headers=i)
    assert r.status_code == 200 and r.json()["active"] is None and r.json()["embedded"] is None
    small = next(m for m in r.json()["models"] if m["id"] == SMALL)
    assert small["default"] and small["state"] == "available" and small["size_bytes"] > 4e8
    assert small["languages"] == 100 and small["license"] == "MIT"

    r = await client.post(f"{API}/{SMALL}/download", headers=i)
    assert r.status_code == 202, r.text
    assert next(m for m in r.json()["models"] if m["id"] == SMALL)["state"] == "queued"
    job = await db.scalar(
        text("SELECT args->>'model_id' FROM procrastinate_jobs WHERE task_name = :t"),
        {"t": embeddings.DOWNLOAD_JOB},
    )
    assert job == SMALL

    row = await db.get(EmbeddingModel, SMALL)
    assert row is not None
    row.state = "ready"  # what the worker leaves once the files check out
    await db.flush()
    r = await client.post(f"{API}/{SMALL}/activate", headers=i)
    assert r.status_code == 200 and r.json()["active"] == SMALL
    assert r.json()["embedded"] == {"done": 0, "total": 0}

    r = await client.post(
        f"{API}/{SMALL}/test", headers=i, json={"query": "late invoice", "passage": "invoice late"}
    )
    assert r.status_code == 200 and r.json()["similarity"] == pytest.approx(1.0)

    assert (await client.delete(f"{API}/{SMALL}", headers=i)).status_code == 204
    assert (await client.get(API, headers=i)).json()["active"] is None
    entries = await db.scalars(
        select(AuditEntry.details)
        .where(AuditEntry.target_id == "embeddings")
        .order_by(AuditEntry.id)
    )
    assert [e["after"]["action"] for e in entries] == ["download", "activate", "delete"]


async def test_errors_say_what_to_do(client: AsyncClient, board: Team) -> None:
    i = board.instance.headers
    r = await client.post(f"{API}/gpt-embeddings/download", headers=i)
    assert r.status_code == 404 and "Pick one of" in r.json()["detail"]
    r = await client.post(f"{API}/{SMALL}/activate", headers=i)
    assert r.status_code == 409 and "Download it first" in r.json()["detail"]
    r = await client.post(f"{API}/{SMALL}/test", headers=i, json={"query": "a", "passage": "b"})
    assert r.status_code == 409
    r = await client.post(f"{API}/{SMALL}/test", headers=i, json={"query": "", "passage": "b"})
    assert r.status_code == 422


@pytest.mark.parametrize("role", ["admin", "member", "agent"])
async def test_only_instance_admins(client: AsyncClient, board: Team, role: str) -> None:
    h = board.by_role(role).headers
    assert (await client.get(API, headers=h)).status_code == 403
    assert (await client.post(f"{API}/{SMALL}/download", headers=h)).status_code == 403
    assert (await client.post(f"{API}/{SMALL}/activate", headers=h)).status_code == 403
    assert (await client.delete(f"{API}/{SMALL}", headers=h)).status_code == 403
    r = await client.post(f"{API}/{SMALL}/test", headers=h, json={"query": "a", "passage": "b"})
    assert r.status_code == 403
