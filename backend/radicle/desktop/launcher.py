"""Runs Radicle on one Mac (ADR 0048): a bundled Postgres, the API and the worker.

The Tauri shell starts this process, waits for the `READY <url>` line on stdout and opens
that URL. Everything lives in the user's Application Support folder.
"""

import json
import logging
import os
import secrets
import signal
import socket
import subprocess
import sys
import tempfile
import threading
import time
from collections.abc import Sequence
from dataclasses import dataclass
from pathlib import Path
from typing import TYPE_CHECKING

if TYPE_CHECKING:
    import uvicorn

log = logging.getLogger(__name__)

APP_NAME = "Radicle"
DB_NAME = "radicle"
# While the app was Gumball Factory (ADR 0048 to ADR 0050) its data lived in this folder and
# Postgres was set up with this role and database. The folder moves on the first launch; the
# role and database stay, since Postgres can't rename the role it is connected as.
LEGACY_APP_NAME = "Gumball Factory"
LEGACY_DB_NAME = "gumball_factory"
# Fixed ports so the browser origin, cookies and MCP URLs survive restarts. A busy port
# falls back to a free one, and the new port is remembered.
APP_PORT = 47800
DB_PORT = 47801
CHROME = Path("/Applications/Google Chrome.app/Contents/MacOS/Google Chrome")


@dataclass(frozen=True)
class Paths:
    data: Path

    @property
    def pgdata(self) -> Path:
        return self.data / "postgres"

    @property
    def logs(self) -> Path:
        return self.data / "logs"

    @property
    def attachments(self) -> Path:
        return self.data / "attachments"

    @property
    def state(self) -> Path:
        return self.data / "state.json"


def default_paths(home: Path | None = None) -> Paths:
    override = os.environ.get("RADICLE_DESKTOP_DATA") or os.environ.get(
        "GUMBALL_FACTORY_DESKTOP_DATA"
    )
    if override:
        return Paths(Path(override))
    support = (home or Path.home()) / "Library" / "Application Support"
    data, legacy = support / APP_NAME, support / LEGACY_APP_NAME
    if legacy.is_dir() and not data.exists():
        legacy.rename(data)
        log.info("Moved the data from %s to %s (ADR 0050)", legacy, data)
    return Paths(data)


@dataclass(frozen=True)
class Bundle:
    """What ships with the app: the backend's migrations, the built SPA and Postgres."""

    backend: Path
    static: Path
    postgres_bin: Path


def bundle() -> Bundle:
    frozen = getattr(sys, "_MEIPASS", None)
    if frozen:
        # Contents/Resources/server/<exe> next to Contents/Resources/postgres.
        resources = Path(sys.executable).resolve().parent.parent
        return Bundle(Path(frozen), Path(frozen) / "static", resources / "postgres" / "bin")
    repo = Path(__file__).resolve().parents[3]
    return Bundle(
        repo / "backend",
        repo / "frontend" / "dist",
        repo / "desktop" / "build" / "postgres" / "bin",
    )


def port_is_free(port: int) -> bool:
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as sock:
        try:
            sock.bind(("127.0.0.1", port))
        except OSError:
            return False
    return True


def pick_port(preferred: int) -> int:
    if port_is_free(preferred):
        return preferred
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as sock:
        sock.bind(("127.0.0.1", 0))
        port: int = sock.getsockname()[1]
        return port


def load_state(paths: Paths) -> dict[str, object]:
    """Ports and secrets for this Mac, created on the first run and kept private (0600)."""
    state: dict[str, object] = {}
    if paths.state.is_file():
        state = json.loads(paths.state.read_text())
    # A Postgres set up before ADR 0050 keeps its role and database names.
    old_install = (paths.pgdata / "PG_VERSION").is_file()
    state.setdefault("db_name", LEGACY_DB_NAME if old_install else DB_NAME)
    state.setdefault("db_password", secrets.token_hex(24))
    state.setdefault("secret_key", secrets.token_hex(32))
    state["app_port"] = pick_port(int(str(state.get("app_port", APP_PORT))))
    state["db_port"] = pick_port(int(str(state.get("db_port", DB_PORT))))
    paths.data.mkdir(parents=True, exist_ok=True)
    paths.state.write_text(json.dumps(state, indent=2))
    paths.state.chmod(0o600)
    return state


def server_env(paths: Paths, state: dict[str, object], static_dir: Path) -> dict[str, str]:
    url = f"http://127.0.0.1:{state['app_port']}"
    db = state.get("db_name", DB_NAME)
    env = {
        "RADICLE_DATABASE_URL": (
            f"postgresql+asyncpg://{db}:{state['db_password']}@127.0.0.1:{state['db_port']}/{db}"
        ),
        "RADICLE_BASE_URL": url,
        "RADICLE_SECRET_KEY": str(state["secret_key"]),
        "RADICLE_STORAGE": "local",
        "RADICLE_STORAGE_DIR": str(paths.attachments),
        "RADICLE_STATIC_DIR": str(static_dir),
        "RADICLE_INTERNAL_URL": url,
    }
    if CHROME.is_file():
        env["RADICLE_CHROMIUM_PATH"] = str(CHROME)
    return env


class Postgres:
    def __init__(
        self, bin_dir: Path, paths: Paths, port: int, password: str, name: str = DB_NAME
    ) -> None:
        self.bin_dir = bin_dir
        self.paths = paths
        self.port = port
        self.password = password
        self.name = name

    def _run(self, *args: str) -> None:
        subprocess.run([str(self.bin_dir / args[0]), *args[1:]], check=True)  # noqa: S603

    def init(self) -> None:
        if (self.paths.pgdata / "PG_VERSION").is_file():
            return
        with tempfile.NamedTemporaryFile("w", delete=False) as pwfile:
            pwfile.write(self.password)
        try:
            self._run(
                "initdb", "-D", str(self.paths.pgdata), "-U", self.name, f"--pwfile={pwfile.name}",
                "--auth=scram-sha-256", "--encoding=UTF8", "--locale=C",
            )  # fmt: skip
        finally:
            os.unlink(pwfile.name)

    def start(self) -> None:
        self.paths.logs.mkdir(parents=True, exist_ok=True)
        # TCP on 127.0.0.1 only, no Unix socket: its path would depend on the user's home.
        options = f"-p {self.port} -k '' -c listen_addresses=127.0.0.1"
        self._run(
            "pg_ctl", "-D", str(self.paths.pgdata), "-l", str(self.paths.logs / "postgres.log"),
            "-w", "-t", "60", "-o", options, "start",
        )  # fmt: skip

    def ensure_database(self) -> None:
        import psycopg

        with psycopg.connect(
            host="127.0.0.1", port=self.port, user=self.name, password=self.password,
            dbname="postgres", autocommit=True,
        ) as conn:  # fmt: skip
            found = conn.execute("SELECT 1 FROM pg_database WHERE datname = %s", (self.name,))
            if found.fetchone() is None:
                conn.execute(f'CREATE DATABASE "{self.name}"')

    def stop(self) -> None:
        if (self.paths.pgdata / "postmaster.pid").is_file():
            self._run("pg_ctl", "-D", str(self.paths.pgdata), "-m", "fast", "-w", "stop")


def migrate(backend: Path) -> None:
    from alembic import command
    from alembic.config import Config

    config = Config(str(backend / "alembic.ini"))
    config.set_main_option("script_location", str(backend / "migrations"))
    command.upgrade(config, "head")


def worker_command() -> list[str]:
    if getattr(sys, "frozen", False):
        return [sys.executable, "worker"]
    return [sys.executable, "-m", "radicle.desktop", "worker"]


def watch_parent(on_exit: threading.Event, poll: float = 1.0) -> None:
    """Stops the server when the Mac app quits without saying goodbye (crash, kill -9)."""
    parent = os.getppid()

    def watch() -> None:
        while not on_exit.is_set():
            if os.getppid() != parent:
                on_exit.set()
            time.sleep(poll)

    threading.Thread(target=watch, daemon=True).start()


def run(argv: Sequence[str] = ()) -> None:
    if list(argv[:1]) == ["worker"]:
        from radicle.cli import main as cli

        cli(["worker", "--concurrency", "2"])
        return
    paths = default_paths()
    state = load_state(paths)
    files = bundle()
    os.environ.update(server_env(paths, state, files.static))
    paths.attachments.mkdir(parents=True, exist_ok=True)
    pg = Postgres(
        files.postgres_bin,
        paths,
        int(str(state["db_port"])),
        str(state["db_password"]),
        str(state["db_name"]),
    )
    pg.init()
    pg.start()
    worker: subprocess.Popen[bytes] | None = None
    try:
        pg.ensure_database()
        migrate(files.backend)
        worker = subprocess.Popen(worker_command())  # noqa: S603
        serve(int(str(state["app_port"])))
    finally:
        if worker is not None:
            worker.terminate()
            try:
                worker.wait(timeout=10)
            except subprocess.TimeoutExpired:
                worker.kill()
        pg.stop()


# Seconds the server waits for open connections (the MCP client, a browser tab) before it
# closes them. The Mac app kills the server 15 s after asking it to stop, which would leave
# Postgres and the worker running.
SHUTDOWN_GRACE = 5


def server_config(port: int) -> "uvicorn.Config":
    import uvicorn

    from radicle.main import app

    return uvicorn.Config(
        app,
        host="127.0.0.1",
        port=port,
        log_level="info",
        timeout_graceful_shutdown=SHUTDOWN_GRACE,
    )


def serve(port: int) -> None:
    import uvicorn

    server = uvicorn.Server(server_config(port))
    stop = threading.Event()
    watch_parent(stop)

    def exit_when_stopped() -> None:
        stop.wait()
        server.should_exit = True

    threading.Thread(target=exit_when_stopped, daemon=True).start()
    original_startup = server.startup

    async def startup(sockets: list[socket.socket] | None = None) -> None:
        await original_startup(sockets)
        # Approvals is the home page (ADR 0047, D3).
        print(f"READY http://127.0.0.1:{port}/approvals", flush=True)

    server.startup = startup  # type: ignore[method-assign]
    # Uvicorn raises SIGTERM or SIGINT again once it has shut down. Without a handler of our
    # own that would kill this process before it stops the worker and Postgres.
    for signum in (signal.SIGTERM, signal.SIGINT):
        signal.signal(signum, lambda *_: None)
    server.run()
    stop.set()
