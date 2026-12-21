import socket
import stat
from pathlib import Path

import pytest

from radicle.desktop import launcher
from radicle.desktop.launcher import Paths, Postgres


def test_default_paths_live_in_application_support(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.delenv("RADICLE_DESKTOP_DATA", raising=False)
    monkeypatch.delenv("GUMBALL_FACTORY_DESKTOP_DATA", raising=False)
    data = launcher.default_paths().data
    assert data == Path.home() / "Library" / "Application Support" / "Radicle"


def test_default_paths_can_be_moved(monkeypatch: pytest.MonkeyPatch, tmp_path: Path) -> None:
    monkeypatch.setenv("RADICLE_DESKTOP_DATA", str(tmp_path))
    assert launcher.default_paths().data == tmp_path


def test_gumball_factory_data_moves_to_radicle_once(
    monkeypatch: pytest.MonkeyPatch, tmp_path: Path
) -> None:
    """ADR 0050: the first launch as Radicle moves the Gumball Factory folder."""
    monkeypatch.delenv("RADICLE_DESKTOP_DATA", raising=False)
    monkeypatch.delenv("GUMBALL_FACTORY_DESKTOP_DATA", raising=False)
    support = tmp_path / "Library" / "Application Support"
    (support / "Gumball Factory" / "postgres").mkdir(parents=True)
    data = launcher.default_paths(home=tmp_path).data
    assert data == support / "Radicle" and (data / "postgres").is_dir()
    assert not (support / "Gumball Factory").exists()
    # Both exist: nothing moves.
    (support / "Gumball Factory").mkdir()
    assert launcher.default_paths(home=tmp_path).data == support / "Radicle"
    assert (support / "Gumball Factory").is_dir()


def test_the_gumball_factory_variable_still_moves_the_data(
    monkeypatch: pytest.MonkeyPatch, tmp_path: Path
) -> None:
    monkeypatch.delenv("RADICLE_DESKTOP_DATA", raising=False)
    monkeypatch.setenv("GUMBALL_FACTORY_DESKTOP_DATA", str(tmp_path))
    assert launcher.default_paths().data == tmp_path


def test_an_install_from_before_the_rename_keeps_its_database(tmp_path: Path) -> None:
    old = Paths(tmp_path / "old")
    (old.pgdata).mkdir(parents=True)
    (old.pgdata / "PG_VERSION").write_text("16")
    assert launcher.load_state(old)["db_name"] == "gumball_factory"
    env = launcher.server_env(old, launcher.load_state(old), tmp_path / "static")
    assert env["RADICLE_DATABASE_URL"].startswith("postgresql+asyncpg://gumball_factory:")
    assert env["RADICLE_DATABASE_URL"].endswith("/gumball_factory")
    assert launcher.load_state(Paths(tmp_path / "new"))["db_name"] == "radicle"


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
    assert env["RADICLE_BASE_URL"] == "http://127.0.0.1:47800"
    assert env["RADICLE_DATABASE_URL"].endswith("pw@127.0.0.1:47801/radicle")
    assert env["RADICLE_STORAGE_DIR"] == str(tmp_path / "attachments")
    assert env["RADICLE_STATIC_DIR"] == str(tmp_path / "static")
    assert env["RADICLE_SECRET_KEY"] == "k"


def test_worker_runs_the_same_program(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(launcher.sys, "frozen", True, raising=False)
    assert launcher.worker_command()[1:] == ["worker"]
    monkeypatch.setattr(launcher.sys, "frozen", False)
    assert launcher.worker_command()[1:] == ["-m", "radicle.desktop", "worker"]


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
