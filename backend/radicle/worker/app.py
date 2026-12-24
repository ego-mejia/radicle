"""The Procrastinate app run by `radicle worker`. One task per registered job handler."""

import importlib
import logging
from typing import Any

import procrastinate

from radicle.platform.config import get_settings
from radicle.platform.db.session import get_sessionmaker
from radicle.platform.services import queue

log = logging.getLogger("radicle.worker")

# Modules that register job handlers with @queue.handler.
JOB_MODULES: tuple[str, ...] = (
    "radicle.platform.services.jobs",
    "radicle.platform.services.embeddings",
    "radicle.docket.services.templates",
    "radicle.docket.services.attachments",
    "radicle.docket.services.bulk",
    "radicle.docket.services.ranking",
    "radicle.docket.services.periods",
    "radicle.docket.services.flow_events",
    "radicle.docket.services.flow_triggers",
    "radicle.docket.services.github_sync",
    "radicle.docket.services.linked_packs",
    "radicle.docket.services.skill_index",
    "radicle.platform.services.audit",
    "radicle.folio.services.rag",
    "radicle.folio.services.quality",
    "radicle.folio.services.comment_events",
    "radicle.folio.services.notices",
    "radicle.folio.services.share",
    "radicle.folio.services.actions",
    "radicle.folio.services.views",
    "radicle.folio.services.import_run",
    "radicle.folio.services.exports",
    "radicle.platform.services.events",
    "radicle.platform.services.email",
    "radicle.platform.services.webhooks",
    "radicle.platform.services.chat_notices",
    "radicle.platform.services.chat_commands",
    "radicle.platform.services.chat_previews",
    "radicle.platform.services.automation",
    "radicle.folio.services.automation_actions",
    "radicle.folio.services.chat_commands",
    "radicle.folio.services.public_events",
)
# Jobs the worker defers on a schedule (cron in UTC).
PERIODIC: dict[str, str] = {
    "daily_snapshot": "5 * * * *",
    "audit_retention": "30 3 * * *",
    # Picks up events whose wake-up job was lost (a crash between commit and dispatch).
    "platform_dispatch_events": "* * * * *",
    # What changed in the repos connected to GitHub (RAD-198).
    "github_sync": "*/2 * * * *",
    # Flows that run on a schedule (RAD-197).
    "docket_flow_schedule": "* * * * *",
    # Verified pages past their date turn Outdated (Folio 2.7).
    "folio_outdate": "15 4 * * *",
    # Docs whose vectors are missing because the search model wasn't answering (RAD-216).
    "folio_reembed_catch_up": "*/10 * * * *",
    # Reads per page and day for "Most read" (Folio 2.7).
    "folio_view_counts": "25 * * * *",
    # Scheduled automation rules that are due (Folio 5.6).
    "platform_automation_schedule": "35 * * * *",
}


def conninfo(database_url: str) -> str:
    """SQLAlchemy URL to a libpq one: postgresql+asyncpg://... -> postgresql://..."""
    scheme, _, rest = database_url.partition("://")
    return f"{scheme.split('+')[0]}://{rest}"


async def run_handler(name: str, args: dict[str, Any]) -> None:
    """Run one job in its own transaction."""
    async with get_sessionmaker()() as db:
        try:
            await queue.HANDLERS[name](db, **args)
            await db.commit()
        except BaseException:
            await db.rollback()
            raise


def _task(name: str) -> Any:
    async def run(**args: Any) -> None:
        log.info("job %s %s", name, args)
        # Periodic tasks receive the schedule timestamp; handlers do not need it.
        args.pop("timestamp", None)
        await run_handler(name, args)

    run.__name__ = name
    return run


def build_app() -> procrastinate.App:
    for module in JOB_MODULES:
        importlib.import_module(module)
    app = procrastinate.App(
        connector=procrastinate.PsycopgConnector(conninfo=conninfo(get_settings().database_url))
    )
    for name in queue.HANDLERS:
        task = app.task(name=name, queue=queue.QUEUE, pass_context=False)(_task(name))
        if name in PERIODIC:
            app.periodic(cron=PERIODIC[name], periodic_id=name)(task)
    return app
