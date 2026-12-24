"""MCP App views (RAD-177): the built page when there is one, how to build it otherwise."""

from collections.abc import Iterator
from pathlib import Path

import pytest

from radicle.platform.config import get_settings
from radicle.platform.services import mcp_apps


@pytest.fixture
def static(monkeypatch: pytest.MonkeyPatch, tmp_path: Path) -> Iterator[Path]:
    monkeypatch.setenv("RADICLE_STATIC_DIR", str(tmp_path))
    get_settings.cache_clear()
    yield tmp_path
    get_settings.cache_clear()


def test_serves_the_built_view(static: Path) -> None:
    (static / "mcp-apps").mkdir()
    (static / "mcp-apps" / "view-blocks.html").write_text("<p>kit</p>", encoding="utf-8")
    assert mcp_apps.page("view-blocks") == "<p>kit</p>"


def test_says_how_to_build_it_when_missing(static: Path) -> None:
    page = mcp_apps.page("view-blocks")
    assert "pnpm build" in page and "RADICLE_STATIC_DIR" in page
