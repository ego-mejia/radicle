import os
import socket
import stat
import subprocess
import sys
import time
from collections.abc import Callable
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


def test_days_start_at_this_macs_midnight(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.delenv("RADICLE_TIMEZONE", raising=False)
    link = tmp_path / "localtime"
    link.symlink_to("/var/db/timezone/zoneinfo/America/Mexico_City")
    assert launcher.system_timezone(link) == "America/Mexico_City"
    odd = tmp_path / "odd"
    odd.symlink_to("/somewhere/zoneinfo/Mars/Olympus")
    assert launcher.system_timezone(odd) == "UTC"
    assert launcher.system_timezone(tmp_path / "missing") == "UTC"
    monkeypatch.setenv("RADICLE_TIMEZONE", "Europe/Madrid")
    assert launcher.system_timezone(link) == "Europe/Madrid"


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
    monkeypatch.setattr(pg, "running", lambda: False)
    monkeypatch.setattr(pg, "clear_strays", lambda: calls.append(("clear_strays",)) or [])
    pg.init()
    pg.start()
    (tmp_path / "postgres").mkdir()
    (tmp_path / "postgres" / "postmaster.pid").write_text("1")
    pg.stop()
    assert [call[0] for call in calls] == ["initdb", "clear_strays", "pg_ctl", "pg_ctl"]
    assert "--auth=scram-sha-256" in calls[0]
    assert "-p 47801 -k '' -c listen_addresses=127.0.0.1" in calls[2]
    assert calls[3][-1] == "stop"


def test_server_closes_lingering_connections_before_the_app_kills_it() -> None:
    config = launcher.server_config(47800)
    assert config.host == "127.0.0.1"
    assert config.port == 47800
    # The Mac app sends SIGTERM and kills the server 15 s later (desktop/src-tauri).
    assert config.timeout_graceful_shutdown == launcher.SHUTDOWN_GRACE
    assert launcher.SHUTDOWN_GRACE < 15


def test_a_port_left_in_time_wait_is_kept() -> None:
    """ADR 0051, R1: reopening right after quitting keeps the port, so the session survives."""
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as server:
        server.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
        server.bind(("127.0.0.1", 0))
        server.listen()
        port = server.getsockname()[1]
        client = socket.create_connection(("127.0.0.1", port))
        conn, _ = server.accept()
        # The side that closes first keeps the connection in TIME_WAIT on the server's port.
        conn.close()
        client.close()
    assert launcher.pick_port(port) == port


def _bundle_with(tmp_path: Path, *names: str) -> Path:
    versions = tmp_path / "backend" / "migrations" / "versions"
    versions.mkdir(parents=True, exist_ok=True)
    for name in names:
        (versions / name).write_text(f"# {name}\n")
    return tmp_path / "backend"


def test_migrations_run_only_when_the_app_brings_new_ones(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    runs: list[Path] = []
    monkeypatch.setattr(launcher, "migrate", runs.append)
    paths = Paths(tmp_path / "data")
    state = launcher.load_state(paths)
    backend = _bundle_with(tmp_path, "0001_a.py")
    assert launcher.migrate_if_needed(backend, paths, state) is True
    # Next launch, same app: alembic is skipped.
    state = launcher.load_state(paths)
    assert launcher.migrate_if_needed(backend, paths, state) is False
    # An update with a new migration runs it once.
    _bundle_with(tmp_path, "0002_b.py")
    assert launcher.migrate_if_needed(backend, paths, state) is True
    assert launcher.migrate_if_needed(backend, paths, launcher.load_state(paths)) is False
    # A database that was just created always migrates.
    assert launcher.migrate_if_needed(backend, paths, state, fresh=True) is True
    assert runs == [backend, backend, backend]


class _Process:
    def __init__(self, args: list[str]) -> None:
        self.args = args
        self.calls: list[str] = []

    def terminate(self) -> None:
        self.calls.append("terminate")

    def wait(self, timeout: float) -> int:
        self.calls.append("wait")
        return 0

    def kill(self) -> None:  # pragma: no cover - only when wait times out
        self.calls.append("kill")


def test_the_worker_starts_once_and_stops_with_the_server(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    started: list[_Process] = []

    def popen(args: list[str]) -> _Process:
        started.append(_Process(args))
        return started[-1]

    monkeypatch.setattr(launcher.subprocess, "Popen", popen)
    worker = launcher.Worker()
    worker.stop()  # Never started: nothing to stop.
    worker.start()
    worker.start()
    worker.stop()
    assert len(started) == 1
    assert started[0].args == launcher.worker_command()
    assert started[0].calls == ["terminate", "wait"]


def test_the_window_enters_with_a_fresh_key_as_this_macs_account(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setattr(launcher.getpass, "getuser", lambda: "Monica.Diaz")
    env = launcher.desktop_env("k3y")
    assert env["RADICLE_DESKTOP_KEY"] == "k3y"
    assert env["RADICLE_DESKTOP_USER"] == "monica-diaz"
    assert env["RADICLE_DESKTOP_USER_NAME"]
    assert launcher.entry_path("k3y") == "/api/v1/desktop/enter?key=k3y"
    # A login too short for a handle falls back to "owner".
    monkeypatch.setattr(launcher.getpass, "getuser", lambda: "m")
    assert launcher.owner_identity()[0] == "owner"
    # The key is never logged by uvicorn.
    assert launcher.server_config(47800).access_log is False


def test_the_api_import_ends_before_alembic_runs(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    """Alembic importing SQLAlchemy while the API thread imports it crashed every update."""
    events: list[str] = []

    def slow_import(name: str) -> None:
        time.sleep(0.2)
        events.append("api imported")

    class FakePostgres:
        def __init__(self, *args: object) -> None:
            pass

        def init(self) -> bool:
            events.append("pg init")
            return False

        def start(self) -> None:
            events.append("pg start")

        def ensure_database(self) -> bool:
            events.append("ensure database")
            return False

        def stop(self) -> None:
            events.append("pg stop")

    class FakeWorker:
        def start(self) -> None:
            pass

        def stop(self) -> None:
            pass

    state = {"app_port": 1, "db_port": 2, "db_password": "pw", "db_name": "radicle"}
    monkeypatch.setattr(launcher, "default_paths", lambda: Paths(tmp_path))
    monkeypatch.setattr(launcher, "load_state", lambda paths: state)
    monkeypatch.setattr(launcher, "bundle", lambda: launcher.Bundle(tmp_path, tmp_path, tmp_path))
    monkeypatch.setattr(launcher, "server_env", lambda *args: {})
    monkeypatch.setattr(launcher, "desktop_env", lambda key: {})
    monkeypatch.setattr(launcher.importlib, "import_module", slow_import)
    monkeypatch.setattr(launcher, "Postgres", FakePostgres)
    monkeypatch.setattr(launcher, "Worker", FakeWorker)
    monkeypatch.setattr(
        launcher, "migrate_if_needed", lambda *args, **kwargs: events.append("migrate")
    )
    monkeypatch.setattr(launcher, "serve", lambda *args, **kwargs: events.append("serve"))
    launcher.run()
    assert events == [
        "pg init",
        "pg start",
        "api imported",
        "ensure database",
        "migrate",
        "serve",
        "pg stop",
    ]


def test_postgres_running_reads_pg_ctl_status(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    codes = iter([0, 3])
    seen: list[list[str]] = []

    def run(args: list[str], **kwargs: object) -> launcher.subprocess.CompletedProcess[bytes]:
        seen.append(args)
        return launcher.subprocess.CompletedProcess(args, next(codes))

    monkeypatch.setattr(launcher.subprocess, "run", run)
    pg = Postgres(tmp_path / "bin", Paths(tmp_path), 47801, "pw")
    assert pg.running() is True
    assert pg.running() is False
    assert seen[0][-1] == "status"


def _wait_for(check: Callable[[], bool]) -> None:
    deadline = time.monotonic() + 2
    while not check() and time.monotonic() < deadline:
        time.sleep(0.01)


def test_postgres_and_the_worker_come_back_when_something_stops_them() -> None:
    """RAD-179: Postgres got a SIGTERM from outside the app and every page answered 500."""
    events: list[str] = []

    class StoppedPostgres:
        up = False

        def running(self) -> bool:
            return self.up

        def start(self) -> None:
            events.append("pg start")
            self.up = True

    class DeadWorker:
        dead = True

        def died(self) -> bool:
            return self.dead

        def restart(self) -> None:
            events.append("worker restart")
            self.dead = False

    done = launcher.threading.Event()
    thread = launcher.keep_alive(StoppedPostgres(), DeadWorker(), done, every=0.01)  # type: ignore[arg-type]
    _wait_for(lambda: len(events) >= 2)
    done.set()
    thread.join(timeout=1)
    assert events == ["pg start", "worker restart"]
    assert not thread.is_alive()


def test_the_watch_keeps_going_when_postgres_will_not_start() -> None:
    tries: list[int] = []

    class BrokenPostgres:
        def running(self) -> bool:
            return False

        def start(self) -> None:
            tries.append(1)
            raise launcher.subprocess.CalledProcessError(1, "pg_ctl")

    class FineWorker:
        def died(self) -> bool:
            return False

    done = launcher.threading.Event()
    thread = launcher.keep_alive(BrokenPostgres(), FineWorker(), done, every=0.01)  # type: ignore[arg-type]
    _wait_for(lambda: len(tries) >= 3)
    done.set()
    thread.join(timeout=1)
    assert len(tries) >= 3


def test_a_worker_that_exited_is_started_again(monkeypatch: pytest.MonkeyPatch) -> None:
    started: list[_Process] = []

    class Exited(_Process):
        def poll(self) -> int | None:
            return 1

    def popen(args: list[str]) -> _Process:
        started.append(Exited(args))
        return started[-1]

    monkeypatch.setattr(launcher.subprocess, "Popen", popen)
    worker = launcher.Worker()
    assert worker.died() is False  # Never started.
    worker.start()
    assert worker.died() is True
    worker.restart()
    assert len(started) == 2


def _orphan(cwd: Path, title: str) -> int:
    """A process launchd adopts, named like a Postgres child, running in `cwd`."""
    script = (
        f'cd "{cwd}" && (exec -a "{title}" sleep 60 >/dev/null 2>&1 &); '
        f'sleep 0.2; pgrep -n -f "^{title}"'
    )
    started = subprocess.run(
        ["/bin/bash", "-c", script], capture_output=True, text=True, check=True
    )
    return int(started.stdout.split()[-1])


def _alive(pid: int) -> bool:
    try:
        os.kill(pid, 0)
    except ProcessLookupError:
        return False
    return True


@pytest.mark.skipif(
    sys.platform != "darwin", reason="the Mac app's launcher; orphans go to launchd"
)
def test_start_clears_what_a_killed_server_left_behind(tmp_path: Path) -> None:
    """RAD-179: a killed server's startup process kept the shared memory; every restart failed."""
    paths = Paths(tmp_path / "ours")
    paths.pgdata.mkdir(parents=True)
    other = tmp_path / "other-cluster"
    other.mkdir()
    stray = _orphan(paths.pgdata, "postgres: startup rad179")
    elsewhere = _orphan(other, "postgres: startup rad179x")
    try:
        assert Postgres(tmp_path / "bin", paths, 47801, "pw").clear_strays() == [stray]
        assert not _alive(stray)
        assert _alive(elsewhere)
    finally:
        for pid in (stray, elsewhere):
            if _alive(pid):
                os.kill(pid, 9)
