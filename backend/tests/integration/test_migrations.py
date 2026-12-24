import asyncio
from typing import Any

from sqlalchemy import text
from sqlalchemy.ext.asyncio import create_async_engine
from testcontainers.community.postgres import PostgresContainer

from tests.conftest import run_alembic


def _run(url: str, *statements: str) -> list[Any]:
    """Run the statements and return the first column of the last one's rows."""

    async def go() -> list[Any]:
        engine = create_async_engine(url, isolation_level="AUTOCOMMIT")
        async with engine.connect() as conn:
            for sql in statements:
                result = await conn.execute(text(sql))
            rows = [r[0] for r in result] if result.returns_rows else []
        await engine.dispose()
        return rows

    return asyncio.run(go())


def _database(postgres: PostgresContainer, name: str) -> str:
    """A database of its own, so the shared test schema is untouched."""
    admin_url = postgres.get_connection_url()
    _run(admin_url, f"DROP DATABASE IF EXISTS {name}", f"CREATE DATABASE {name}")
    return admin_url.rsplit("/", 1)[0] + f"/{name}"


def test_upgrade_downgrade_upgrade(postgres: PostgresContainer) -> None:
    url = _database(postgres, "migrations_check")
    run_alembic(url, "upgrade", "head")
    run_alembic(url, "downgrade", "base")
    run_alembic(url, "upgrade", "head")
    run_alembic(url, "check")


def test_0083_deletes_what_the_ai_features_kept(postgres: PostgresContainer) -> None:
    """RAD-213: the provider's key and Radi's model go, and saved homes lose their chat."""
    url = _database(postgres, "migrations_llm")
    run_alembic(url, "upgrade", "0083")
    run_alembic(url, "downgrade", "-1")
    _run(
        url,
        "INSERT INTO ai_settings (id, provider, api_key_encrypted) VALUES (1, 'openai', 'x')",
        """INSERT INTO instance_settings (key, value) VALUES ('assistant', '{"api_key": "x"}')""",
        """INSERT INTO folio_home_layouts (id, layout) VALUES (gen_random_uuid(),
        '{"columns": 12, "blocks": [{"id": "a", "type": "text"}, {"id": "b", "type": "chat"}]}')""",
    )
    run_alembic(url, "upgrade", "0083")
    gone = "SELECT count(*) FROM pg_tables WHERE tablename IN "
    assert _run(url, gone + "('ai_settings', 'ai_calls', 'folio_chat_sessions')") == [0]
    assert _run(url, "SELECT count(*) FROM instance_settings WHERE key = 'assistant'") == [0]
    [saved] = _run(url, "SELECT layout FROM folio_home_layouts")
    assert [b["type"] for b in saved["blocks"]] == ["text"]


def test_0101_gives_each_project_its_color(postgres: PostgresContainer) -> None:
    """RAD-207: the ones already there take the palette in turn, oldest first."""
    url = _database(postgres, "migrations_colors")
    run_alembic(url, "upgrade", "0100")
    _run(
        url,
        "INSERT INTO users (id, handle, display_name, kind) "
        "VALUES (gen_random_uuid(), 'monica', 'Mónica', 'human')",
        "INSERT INTO projects (id, key, name, created_by, created_at) SELECT gen_random_uuid(), "
        "'P' || n, 'P', (SELECT id FROM users LIMIT 1), now() + n * interval '1 day' "
        "FROM generate_series(1, 10) n",
    )
    run_alembic(url, "upgrade", "0101")
    colors = _run(url, "SELECT color FROM projects ORDER BY created_at")
    assert colors[:3] == ["lime", "blue", "orange"] and colors[9] == "lime"
    assert len(set(colors)) == 9
    run_alembic(url, "downgrade", "0100")
