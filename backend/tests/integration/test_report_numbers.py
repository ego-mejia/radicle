"""RAD-192 (ADR 0079): what Radicle counts for a report, and whether a number is true."""

from typing import Any

import pytest
from httpx import AsyncClient
from sqlalchemy import select, text
from sqlalchemy.ext.asyncio import AsyncSession

from radicle.docket.services import number_checks, report_numbers
from radicle.docket.services.number_checks import Source
from radicle.platform.db.models import User
from tests.conftest import Actor, Team, new_ticket, patch_ticket
from tests.integration.test_fixes import move
from tests.mcp.conftest import McpFor, error_text, payload
from tests.mcp.conftest import mcp_for as mcp_for

URL = "/api/v1/projects/PA/report-numbers"


async def close(client: AsyncClient, team: Team, key: str) -> None:
    for status in ("In Progress", "In Review", "Done"):
        await move(client, team, key, status)


async def numbers(client: AsyncClient, actor: Actor, url: str = URL) -> dict[str, Any]:
    r = await client.get(url, headers=actor.headers)
    assert r.status_code == 200, r.text
    return {n["id"]: n for n in r.json()["items"]}


@pytest.fixture
async def week(client: AsyncClient, board: Team) -> Team:
    """Three tickets of V1, a bug among them, and one that is closed."""
    for fields in ({"title": "Pay"}, {"title": "Mail", "type": "bug"}, {"title": "Old menu"}):
        await new_ticket(client, board.member, milestone="V1", **fields)
    await close(client, board, "PA-1")
    return board


async def test_what_happened_and_how_it_is_now(client: AsyncClient, week: Team) -> None:
    found = await numbers(client, week.viewer)
    said = {id: found[id]["value"] for id in found}
    assert said == {
        "closed": 1,
        "closed_before": 0,
        "created": 3,
        "bugs_created": 1,
        "bugs_closed": 0,
        "open": 2,
        "in_progress": 0,
        "bugs_open": 1,
        "blocked": 0,
        "late": 0,
        "area:Backend": 1,
        "days_to_close": 0,
        "milestone:V1:total": 3,
        "milestone:V1:done": 1,
        "milestone:V1:left": 2,
        "milestone:V1:percent": 33.3,
    }
    # The number is the one its own query gives.
    for id in ("closed", "bugs_open", "area:Backend", "milestone:V1:left"):
        q = {"q": found[id]["query"]}
        r = await client.get("/api/v1/tickets", headers=week.viewer.headers, params=q)
        assert r.json()["total"] == found[id]["value"], id
    before = await numbers(client, week.viewer, f"{URL}?from=2026-01-01&to=2026-01-07")
    assert (before["closed"]["value"], before["created"]["value"]) == (0, 0)
    assert "days_to_close" not in before, "nothing was closed, so there is no median"


async def test_of_a_ticket(client: AsyncClient, week: Team) -> None:
    m = week.member
    await patch_ticket(client, m, "PA-1", estimate_hours=4)
    await client.post("/api/v1/tickets/PA-1/comments", headers=m.headers, json={"body_md": "Hi"})
    r = await client.post("/api/v1/tickets/PA-1/worklogs", headers=m.headers, json={"minutes": 90})
    assert r.status_code == 201, r.text
    await new_ticket(client, m, title="Part", parent="PA-1")
    found = await numbers(client, week.viewer, "/api/v1/tickets/PA-1/report-numbers")
    assert {id: n["value"] for id, n in found.items()} == {
        "days_to_close": 0,
        "comments": 1,
        "reopened": 0,
        "estimate_hours": 4,
        "hours_logged": 1.5,
        "subtickets": 1,
        "subtickets_done": 0,
    }
    assert (await numbers(client, week.viewer))["hours_logged"]["value"] == 1.5


async def test_who_and_what_days(client: AsyncClient, week: Team) -> None:
    for url in (URL, "/api/v1/tickets/PA-1/report-numbers"):
        assert (await client.get(url, headers=week.outsider.headers)).status_code == 404
        assert (await client.get(url, headers={"Authorization": "Bearer x"})).status_code == 401
    for days in ("from=2026-02-01&to=2026-01-01", "from=2020-01-01&to=2026-01-01"):
        r = await client.get(f"{URL}?{days}", headers=week.viewer.headers)
        assert r.status_code == 422 and "up to 400" in r.json()["detail"]


async def test_a_restricted_ticket_never_counts(
    client: AsyncClient, week: Team, db: AsyncSession
) -> None:
    await db.execute(
        text(
            "with l as (insert into security_levels (id, project_id, name, include_participants) "
            "select gen_random_uuid(), project_id, 'Secret', true from tickets where number = 1 "
            "returning id) update tickets set security_level_id = (select id from l) "
            "where number = 1"
        )
    )
    found = await numbers(client, week.member)
    assert (found["closed"]["value"], found["created"]["value"]) == (0, 2)
    r = await client.get("/api/v1/tickets/PA-1/report-numbers", headers=week.member.headers)
    assert r.status_code == 422 and r.json()["type"].endswith("/restricted_ticket")
    said = await wrong(db, week, Source("1", "x", ticket="PA-1"))
    assert said is not None and "security level" in said


async def wrong(db: AsyncSession, team: Team, source: Source) -> str | None:
    user = await db.scalar(select(User).where(User.handle == team.member.handle))
    assert user is not None
    known = {"closed": report_numbers.Number("closed", 1, "tickets", "closed")}
    return await number_checks.problem(db, user, source, known)


@pytest.mark.parametrize(
    ("source", "said"),
    [
        (Source("1", "x", id="closed"), None),
        (Source("2", "x", id="closed"), "You say 2 and closed is 1."),
        (Source("2", "x", id="nope"), "there is no 'nope'"),
        (Source("2", "x", query="project = PA AND category != done"), None),
        (Source("3", "x", query="project = PA AND category != done"), "gives 2"),
        (Source("40", "x", ticket="pa-2"), None),
        (Source("12", "x", ticket="PA-2"), None),
        (Source("10", "x", ticket="PA-2"), None),
        (Source("4", "x", ticket="PA-2"), "PA-2 does not say 4."),
        (Source("4", "x", ticket="PA-404"), "PA-404 not found"),
        (Source("many", "x", id="closed"), "is not a number"),
        (Source("2", "x"), "one of id, query or ticket"),
        (Source("2", "x", id="closed", ticket="PA-1"), "one of id, query or ticket"),
    ],
)
async def test_whether_it_is_true(
    client: AsyncClient, week: Team, db: AsyncSession, source: Source, said: str | None
) -> None:
    await patch_ticket(client, week.member, "PA-2", description_md="It lost 40 emails.")
    body = {"body_md": "And 12 more on Monday, diez de ellos de noche."}
    await client.post("/api/v1/tickets/PA-2/comments", headers=week.member.headers, json=body)
    found = await wrong(db, week, source)
    assert found is None if said is None else said in (found or ""), found


async def test_from_the_chat(week: Team, mcp_for: McpFor) -> None:
    async with mcp_for(week.member) as mcp:
        found = payload(await mcp.call_tool("get_report_numbers", {"project": "PA"}))
        [closed] = [n for n in found["numbers"] if n["id"] == "closed"]
        assert closed["value"] == 1 and "resolved >=" in closed["query"] and found["start"]
        of = payload(await mcp.call_tool("get_report_numbers", {"ticket": "PA-1"}))
        assert "start" not in of and of["numbers"][0]["id"] == "days_to_close"
        assert "one of them" in error_text(await mcp.call_tool("get_report_numbers", {}))
