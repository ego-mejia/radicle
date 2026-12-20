import socket
import stat
from pathlib import Path

import pytest

from gumball_factory.desktop import launcher
from gumball_factory.desktop.launcher import Paths, Postgres


def test_default_paths_live_in_application_support(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.delenv("GUMBALL_FACTORY_DESKTOP_DATA", raising=False)
    data = launcher.default_paths().data
    assert data == Path.home() / "Library" / "Application Support" / "Gumball Factory"


def test_default_paths_can_be_moved(monkeypatch: pytest.MonkeyPatch, tmp_path: Path) -> None:
    monkeypatch.setenv("GUMBALL_FACTORY_DESKTOP_DATA", str(tmp_path))
    assert launcher.default_paths().data == tmp_path


def test_pick_port_keeps_a_free_port_and_skips_a_busy_one() -> None:
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as busy:
        busy.bind(("127.0.0.1", 0))
        busy.listen()
        taken = busy.getsockname()[1]
        other = launcher.pick_port(taken)
        assert other != taken
    assert launcher.pick_port(other) == other


def test_state_is_created_once_and_private(tmp_path: Path) -> None:
    paths = Paths(tmp_path / "data")
    first = launcher.load_state(paths)
    second = launcher.load_state(paths)
    assert first["secret_key"] == second["secret_key"]
    assert first["db_password"] == second["db_password"]
    assert len(str(first["secret_key"])) == 64
    assert stat.S_IMODE(paths.state.stat().st_mode) == 0o600


def test_server_env_points_everything_at_this_mac(tmp_path: Path) -> None:
    paths = Paths(tmp_path)
    state: dict[str, object] = {
        "app_port": 47800, "db_port": 47801, "db_password": "pw", "secret_key": "k",
    }  # fmt: skip
    env = launcher.server_env(paths, state, tmp_path / "static")
    assert env["GUMBALL_FACTORY_BASE_URL"] == "http://127.0.0.1:47800"
    assert env["GUMBALL_FACTORY_DATABASE_URL"].endswith("pw@127.0.0.1:47801/gumball_factory")
    assert env["GUMBALL_FACTORY_STORAGE_DIR"] == str(tmp_path / "attachments")
    assert env["GUMBALL_FACTORY_STATIC_DIR"] == str(tmp_path / "static")
    assert env["GUMBALL_FACTORY_SECRET_KEY"] == "k"


def test_worker_runs_the_same_program(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(launcher.sys, "frozen", True, raising=False)
    assert launcher.worker_command()[1:] == ["worker"]
    monkeypatch.setattr(launcher.sys, "frozen", False)
    assert launcher.worker_command()[1:] == ["-m", "gumball_factory.desktop", "worker"]


def test_postgres_init_and_stop_skip_when_there_is_nothing_to_do(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    calls: list[tuple[str, ...]] = []
    pg = Postgres(tmp_path / "bin", Paths(tmp_path), 47801, "pw")
    monkeypatch.setattr(pg, "_run", lambda *args: calls.append(args))
    pg.stop()
    (tmp_path / "postgres").mkdir()
    (tmp_path / "postgres" / "PG_VERSION").write_text("16")
    pg.init()
    assert calls == []


def test_postgres_init_start_and_stop_call_the_bundled_tools(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    calls: list[tuple[str, ...]] = []
    pg = Postgres(tmp_path / "bin", Paths(tmp_path), 47801, "pw")
    monkeypatch.setattr(pg, "_run", lambda *args: calls.append(args))
    pg.init()
    pg.start()
    (tmp_path / "postgres").mkdir()
    (tmp_path / "postgres" / "postmaster.pid").write_text("1")
    pg.stop()
    assert [call[0] for call in calls] == ["initdb", "pg_ctl", "pg_ctl"]
    assert "--auth=scram-sha-256" in calls[0]
    assert "-p 47801 -k '' -c listen_addresses=127.0.0.1" in calls[1]
    assert calls[2][-1] == "stop"


def test_server_closes_lingering_connections_before_the_app_kills_it() -> None:
    config = launcher.server_config(47800)
    assert config.host == "127.0.0.1"
    assert config.port == 47800
    # The Mac app sends SIGTERM and kills the server 15 s later (desktop/src-tauri).
    assert config.timeout_graceful_shutdown == launcher.SHUTDOWN_GRACE
    assert launcher.SHUTDOWN_GRACE < 15
