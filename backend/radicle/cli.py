"""`radicle` command line: `radicle worker` runs background jobs."""

import argparse
import asyncio
import getpass
import logging
import sys

from radicle.platform.config import get_settings


def _worker(concurrency: int) -> None:
    from radicle.worker.app import build_app

    app = build_app()

    async def run() -> None:
        async with app.open_async():
            await app.run_worker_async(concurrency=concurrency, wait=True)

    asyncio.run(run())


def _backfill(command: str, start: str | None) -> None:
    from datetime import date

    from radicle.docket.services import periods
    from radicle.platform.db.session import dispose_engine, get_sessionmaker

    async def run() -> None:
        async with get_sessionmaker()() as db:
            if command == "backfill-periods":
                count = await periods.backfill(db)
                print(f"{count} status periods rebuilt")
            else:
                count = await periods.backfill_snapshots(db, date.fromisoformat(start or ""))
                print(f"{count} daily rows written")
            await db.commit()
        await dispose_engine()

    asyncio.run(run())


def _folio(command: str) -> None:
    from radicle.folio.services import rag
    from radicle.platform.db.session import dispose_engine, get_sessionmaker

    async def run() -> None:
        async with get_sessionmaker()() as db:
            count = await rag.reembed_missing(db)
            await db.commit()
        print(f"{count} Docs chunks embedded")
        await dispose_engine()

    asyncio.run(run())


def _read_new_password() -> str:
    if not sys.stdin.isatty():
        # Piped in, e.g. `echo "$PASSWORD" | radicle reset-password monica`.
        return sys.stdin.readline().rstrip("\n")
    password = getpass.getpass("New password: ")
    if getpass.getpass("Type it again: ") != password:
        raise SystemExit("The two passwords don't match. Nothing changed.")
    return password


def _reset_password(who: str) -> None:
    """A forgotten password on a server (ADR 0051, E5)."""
    from radicle.platform.db.session import dispose_engine, get_sessionmaker
    from radicle.platform.errors import ProblemError
    from radicle.platform.services import users

    password = _read_new_password()

    async def run() -> str:
        try:
            async with get_sessionmaker()() as db:
                user = await users.reset_password(db, who, password)
                await db.commit()
                return user.handle
        finally:
            await dispose_engine()

    try:
        handle = asyncio.run(run())
    except ProblemError as exc:
        raise SystemExit(exc.detail) from exc
    print(f"@{handle} has a new password. Their open sessions were closed.")


def main(argv: list[str] | None = None) -> None:
    parser = argparse.ArgumentParser(prog="radicle")
    commands = parser.add_subparsers(dest="command", required=True)
    worker = commands.add_parser("worker", help="Run background jobs")
    worker.add_argument("--concurrency", type=int, default=4)
    commands.add_parser("backfill-periods", help="Rebuild status periods from ticket history")
    snapshots = commands.add_parser(
        "backfill-snapshots", help="Recompute daily status counts from a date until today"
    )
    snapshots.add_argument("--from", dest="start", required=True, help="YYYY-MM-DD")
    reset = commands.add_parser(
        "reset-password", help="Set a new password for someone who forgot theirs"
    )
    reset.add_argument("who", help="Handle or email")
    folio = commands.add_parser("folio", help="Docs maintenance")
    folio_commands = folio.add_subparsers(dest="folio_command", required=True)
    folio_commands.add_parser(
        "reembed", help="Embed search chunks that have no vector yet (after setting a provider)"
    )
    args = parser.parse_args(argv)
    logging.basicConfig(level=get_settings().log_level.upper())
    if args.command == "worker":
        _worker(args.concurrency)
    elif args.command == "folio":
        _folio(args.folio_command)
    elif args.command == "reset-password":
        _reset_password(args.who)
    else:
        _backfill(args.command, getattr(args, "start", None))


if __name__ == "__main__":  # pragma: no cover
    main()
