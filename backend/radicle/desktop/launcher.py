"""Runs Radicle on one Mac (ADR 0048): a bundled Postgres, the API and the worker.

The Tauri shell starts this process, waits for the `READY <url>` line on stdout and opens
that URL. Everything lives in the user's Application Support folder.
"""

import getpass
import hashlib
import importlib
import json
import logging
import os
import pwd
import re
import secrets
import signal
import socket
import subprocess
import sys
import tempfile
import threading
import time
from collections.abc import Callable, Sequence
from dataclasses import dataclass
from pathlib import Path
from typing import TYPE_CHECKING
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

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
    """False only when another program listens on the port.

    Binds with SO_REUSEADDR, as uvicorn and Postgres do, so a port the last run left in
    TIME_WAIT counts as free and the app keeps its origin and its session (ADR 0051, R1).
    """
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as sock:
        sock.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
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
    save_state(paths, state)
    return state


def save_state(paths: Paths, state: dict[str, object]) -> None:
    paths.data.mkdir(parents=True, exist_ok=True)
    paths.state.write_text(json.dumps(state, indent=2))
    paths.state.chmod(0o600)


def system_timezone(link: Path = Path("/etc/localtime")) -> str:
    """This Mac's time zone: days in reports, dates and searches start at its midnight."""
    chosen = os.environ.get("RADICLE_TIMEZONE")
    if chosen:
        return chosen
    try:
        name = str(link.readlink()).partition("zoneinfo/")[2]
        return ZoneInfo(name).key
    except (OSError, ValueError, ZoneInfoNotFoundError):
        return "UTC"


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
        "RADICLE_TIMEZONE": system_timezone(),
    }
    if CHROME.is_file():
        env["RADICLE_CHROMIUM_PATH"] = str(CHROME)
    return env


def owner_identity() -> tuple[str, str]:
    """Handle and name for the owner the first launch creates: this Mac's account (ADR 0051)."""
    login = getpass.getuser()
    handle = re.sub(r"[^a-z0-9_-]+", "-", login.lower()).strip("-_")[:32]
    try:
        name = pwd.getpwuid(os.getuid()).pw_gecos.split(",")[0].strip()
    except KeyError:
        name = ""
    return (handle if len(handle) >= 2 else "owner"), (name or login or "Owner")


def desktop_env(key: str) -> dict[str, str]:
    """The window enters with `key`, made on each launch and never written to disk (E1)."""
    handle, name = owner_identity()
    return {
        "RADICLE_DESKTOP_KEY": key,
        "RADICLE_DESKTOP_USER": handle,
        "RADICLE_DESKTOP_USER_NAME": name,
    }


def entry_path(key: str) -> str:
    return f"/api/v1/desktop/enter?key={key}"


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

    def init(self) -> bool:
        """Create the cluster on the first run. True when it did."""
        if (self.paths.pgdata / "PG_VERSION").is_file():
            return False
        with tempfile.NamedTemporaryFile("w", delete=False) as pwfile:
            pwfile.write(self.password)
        try:
            self._run(
                "initdb", "-D", str(self.paths.pgdata), "-U", self.name, f"--pwfile={pwfile.name}",
                "--auth=scram-sha-256", "--encoding=UTF8", "--locale=C",
            )  # fmt: skip
        finally:
            os.unlink(pwfile.name)
        return True

    def start(self) -> None:
        self.paths.logs.mkdir(parents=True, exist_ok=True)
        if not self.running():
            self.clear_strays()
        # TCP on 127.0.0.1 only, no Unix socket: its path would depend on the user's home.
        options = f"-p {self.port} -k '' -c listen_addresses=127.0.0.1"
        self._run(
            "pg_ctl", "-D", str(self.paths.pgdata), "-l", str(self.paths.logs / "postgres.log"),
            "-w", "-t", "60", "-o", options, "start",
        )  # fmt: skip

    def ensure_database(self) -> bool:
        """Create the database if it is missing. True when it did."""
        import psycopg

        with psycopg.connect(
            host="127.0.0.1", port=self.port, user=self.name, password=self.password,
            dbname="postgres", autocommit=True,
        ) as conn:  # fmt: skip
            found = conn.execute("SELECT 1 FROM pg_database WHERE datname = %s", (self.name,))
            if found.fetchone() is not None:
                return False
            conn.execute(f'CREATE DATABASE "{self.name}"')
            return True

    def stop(self) -> None:
        if (self.paths.pgdata / "postmaster.pid").is_file():
            self._run("pg_ctl", "-D", str(self.paths.pgdata), "-m", "fast", "-w", "stop")

    def running(self) -> bool:
        """True while the server in pgdata is up. `pg_ctl status` exits 3 when it is not."""
        status = subprocess.run(  # noqa: S603
            [str(self.bin_dir / "pg_ctl"), "-D", str(self.paths.pgdata), "status"],
            capture_output=True,
            check=False,
        )
        return status.returncode == 0

    def clear_strays(self) -> list[int]:
        """Kill what a killed server left behind, and return their pids.

        Its children keep the shared memory, and no new server starts until they exit
        ("pre-existing shared memory block is still in use"); some never do (RAD-179). Only
        orphans (parent launchd) whose working directory is this pgdata: never the live
        server, its children or another cluster.
        """
        listed = subprocess.run(
            ["/bin/ps", "-axo", "pid=,ppid=,command="], capture_output=True, text=True, check=False
        )
        orphans = []
        for line in listed.stdout.splitlines():
            fields = line.split(None, 2)
            if len(fields) == 3 and fields[1] == "1" and fields[2].startswith("postgres: "):
                orphans.append(int(fields[0]))
        pgdata = self.paths.pgdata.resolve()
        strays = [pid for pid, cwd in _working_dirs(orphans).items() if cwd == pgdata]
        for pid in strays:
            try:
                os.kill(pid, signal.SIGKILL)
            except ProcessLookupError:
                pass
        if strays:
            log.warning("Stopped %d Postgres processes a killed server left behind", len(strays))
            _wait_gone(strays)
        return strays


def _working_dirs(pids: Sequence[int]) -> dict[int, Path]:
    """Each process's working directory, from lsof (`p<pid>` then `n<path>` lines)."""
    if not pids:
        return {}
    listed = subprocess.run(  # noqa: S603
        ["/usr/sbin/lsof", "-a", "-d", "cwd", "-Fn", "-p", ",".join(map(str, pids))],
        capture_output=True,
        text=True,
        check=False,
    )
    found: dict[int, Path] = {}
    pid = 0
    for line in listed.stdout.splitlines():
        if line.startswith("p"):
            pid = int(line[1:])
        elif line.startswith("n") and pid:
            found[pid] = Path(line[1:]).resolve()
    return found


def _wait_gone(pids: Sequence[int], timeout: float = 2.0) -> None:
    deadline = time.monotonic() + timeout
    while time.monotonic() < deadline:
        alive = []
        for pid in pids:
            try:
                os.kill(pid, 0)
                alive.append(pid)
            except ProcessLookupError:
                pass
        if not alive:
            return
        time.sleep(0.05)


def migrate(backend: Path) -> None:
    from alembic import command
    from alembic.config import Config

    config = Config(str(backend / "alembic.ini"))
    config.set_main_option("script_location", str(backend / "migrations"))
    command.upgrade(config, "head")


def migrations_fingerprint(backend: Path) -> str:
    """Names and sizes of the bundled migrations: it changes when an update brings new ones."""
    files = sorted((backend / "migrations" / "versions").glob("*.py"))
    listing = "\n".join(f"{f.name}:{f.stat().st_size}" for f in files)
    return hashlib.sha256(listing.encode()).hexdigest()[:16]


def migrate_if_needed(
    backend: Path, paths: Paths, state: dict[str, object], fresh: bool = False
) -> bool:
    """Run the migrations only when the app brings new ones (ADR 0051, R2). True when it ran.

    `fresh` says Postgres or the database was just created, so the saved fingerprint lies.
    """
    fingerprint = migrations_fingerprint(backend)
    if not fresh and state.get("migrations") == fingerprint:
        return False
    migrate(backend)
    state["migrations"] = fingerprint
    save_state(paths, state)
    return True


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


# Seconds between checks that Postgres and the worker are still up.
WATCH_EVERY = 2.0


def keep_alive(
    pg: "Postgres", worker: "Worker", done: threading.Event, every: float = WATCH_EVERY
) -> threading.Thread:
    """Starts Postgres and the worker again when something outside the app stops them.

    Without it the server kept answering 500 until the app was reopened (RAD-179).
    """

    def watch() -> None:
        while not done.wait(every):
            try:
                if not pg.running():
                    log.warning("Postgres stopped on its own; starting it again")
                    pg.start()
                if worker.died():
                    log.warning("The worker stopped on its own; starting it again")
                    worker.restart()
            except Exception:
                log.exception("Could not start Postgres or the worker again; retrying")

    thread = threading.Thread(target=watch, daemon=True)
    thread.start()
    return thread


def run(argv: Sequence[str] = ()) -> None:
    if list(argv[:1]) == ["worker"]:
        from radicle.cli import main as cli

        cli(["worker", "--concurrency", "2"])
        return
    paths = default_paths()
    state = load_state(paths)
    files = bundle()
    key = secrets.token_urlsafe(32)
    os.environ.update(server_env(paths, state, files.static) | desktop_env(key))
    paths.attachments.mkdir(parents=True, exist_ok=True)
    # Import the API while Postgres starts: both take a few hundred milliseconds (R3).
    api = threading.Thread(target=importlib.import_module, args=("radicle.main",), daemon=True)
    api.start()
    pg = Postgres(
        files.postgres_bin,
        paths,
        int(str(state["db_port"])),
        str(state["db_password"]),
        str(state["db_name"]),
    )
    fresh = pg.init()
    pg.start()
    worker = Worker()
    done = threading.Event()
    keep_alive(pg, worker, done)
    try:
        # Alembic and psycopg import SQLAlchemy too. Importing it from two threads at once
        # breaks on its circular imports, so the API import finishes first.
        api.join()
        fresh = pg.ensure_database() or fresh
        migrate_if_needed(files.backend, paths, state, fresh=fresh)
        # The worker starts once the API answers, so it doesn't slow the window down (R3).
        serve(
            int(str(state["app_port"])),
            entry_path(key),
            on_ready=worker.start,
            network=Network(bool(state.get("lan")), lambda on: _remember_lan(paths, state, on)),
        )
    finally:
        done.set()
        worker.stop()
        pg.stop()


@dataclass(frozen=True)
class Network:
    """Whether others on the local network could enter last time, and how to keep the answer."""

    was_open: bool = False
    remember: Callable[[bool], None] = lambda _: None


def _remember_lan(paths: Paths, state: dict[str, object], on: bool) -> None:
    state["lan"] = on
    save_state(paths, state)


class Worker:
    """The background jobs process, started after the API is ready."""

    def __init__(self) -> None:
        self.process: subprocess.Popen[bytes] | None = None

    def start(self) -> None:
        if self.process is None:
            self.process = subprocess.Popen(worker_command())  # noqa: S603

    def died(self) -> bool:
        """True when it was started and has exited (it stops when the database goes away)."""
        return self.process is not None and self.process.poll() is not None

    def restart(self) -> None:
        self.process = None
        self.start()

    def stop(self) -> None:
        if self.process is None:
            return
        self.process.terminate()
        try:
            self.process.wait(timeout=10)
        except subprocess.TimeoutExpired:
            self.process.kill()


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
        # No access log: the window's first request carries the launch key (ADR 0051, E6).
        access_log=False,
        timeout_graceful_shutdown=SHUTDOWN_GRACE,
    )


def serve(
    port: int,
    entry: str,
    on_ready: Callable[[], None] = lambda: None,
    network: Network = Network(),
) -> None:
    import uvicorn

    from radicle.desktop.lan import LanDoor

    config = server_config(port)
    server = uvicorn.Server(config)
    door = LanDoor(server, port, network.remember)
    config.app.state.local_network = door  # type: ignore[union-attr]
    stop = threading.Event()
    watch_parent(stop)

    def exit_when_stopped() -> None:
        stop.wait()
        server.should_exit = True

    threading.Thread(target=exit_when_stopped, daemon=True).start()
    from radicle.platform.errors import ProblemError

    original_startup = server.startup

    async def startup(sockets: list[socket.socket] | None = None) -> None:
        await original_startup(sockets)
        if network.was_open:
            try:
                await door.open()
            except ProblemError as exc:
                log.warning("The local network stays closed: %s", exc.detail)
        # The entry signs the owner in and lands on Approvals, the home page (ADR 0047, D3).
        print(f"READY http://127.0.0.1:{port}{entry}", flush=True)
        on_ready()

    server.startup = startup  # type: ignore[method-assign]
    original_shutdown = server.shutdown

    async def shutdown(sockets: list[socket.socket] | None = None) -> None:
        from radicle.platform.services.notify_hub import hub

        # The window's live notification stream would hold the quit for SHUTDOWN_GRACE.
        hub.end_streams()
        await original_shutdown(sockets)

    server.shutdown = shutdown  # type: ignore[method-assign]
    # Uvicorn raises SIGTERM or SIGINT again once it has shut down. Without a handler of our
    # own that would kill this process before it stops the worker and Postgres.
    for signum in (signal.SIGTERM, signal.SIGINT):
        signal.signal(signum, lambda *_: None)
    server.run()
    stop.set()
