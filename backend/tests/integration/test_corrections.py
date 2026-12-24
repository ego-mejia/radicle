"""RAD-196 (ADR 0078): what a person rewrote of what an agent wrote."""

from typing import Any

from httpx import AsyncClient
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

from tests.conftest import Actor, Team, new_ticket, patch_ticket

URL = "/api/v1/corrections"
OLD = "La interfaz está desacoplada del dominio."
NEW = "La pantalla y los datos van por separado."


async def found(client: AsyncClient, who: Actor, **params: Any) -> dict[str, Any]:
    r = await client.get(URL, headers=who.headers, params=params)
    assert r.status_code == 200, r.text
    body: dict[str, Any] = r.json()
    return body


async def corrected(client: AsyncClient, team: Team, **fields: Any) -> dict[str, Any]:
    """A ticket an agent writes and the admin rewrites in the app."""
    ticket = await new_ticket(client, team.agent, description_md=OLD, **fields)
    r = await patch_ticket(client, team.instance, ticket["key"], description_md=NEW)
    assert r.status_code == 200, r.text
    return ticket


async def test_a_ticket_an_agent_wrote_and_a_person_changed(
    client: AsyncClient, board: Team
) -> None:
    ticket = await corrected(client, board)
    listing = await found(client, board.instance)
    [one] = listing["items"]
    assert one["kind"] == "ticket" and one["key"] == ticket["key"]
    assert one["link"] == f"/t/{ticket['key']}" and one["by"] == board.instance.handle
    assert one["rewrites"] == [
        {
            "before": "interfaz está desacoplada del dominio.",
            "after": "pantalla y los datos van por separado.",
            "sentence": NEW,
        }
    ]
    assert one["said"] is None and one["used_in"] == []
    assert listing["total"] == 1
    assert listing["estimate"]["tokens_max"] > listing["estimate"]["tokens"] > 0

    # The title too. A second change by the same person is not another correction.
    await patch_ticket(client, board.instance, ticket["key"], title="Separar pantalla y datos")
    await patch_ticket(client, board.instance, ticket["key"], description_md="Van aparte.")
    [title, _] = (await found(client, board.instance))["items"]
    assert (title["rewrites"][0]["before"], title["rewrites"][0]["after"]) == (
        "Ticket",
        "Separar pantalla y datos",
    )


async def test_what_a_persons_own_claude_wrote_counts_and_what_they_wrote_does_not(
    client: AsyncClient, board: Team
) -> None:
    # Through a token it was their Claude who wrote; in the app it was them.
    by_claude = await new_ticket(client, board.member, description_md=OLD)
    by_hand = await new_ticket(client, board.instance, description_md=OLD)
    for ticket in (by_claude, by_hand):
        await patch_ticket(client, board.instance, ticket["key"], description_md=NEW)
    assert [c["key"] for c in (await found(client, board.instance))["items"]] == [by_claude["key"]]

    # And what an agent changes in what another agent wrote is not a person's correction.
    other = await new_ticket(client, board.agent, description_md=OLD)
    await patch_ticket(client, board.member, other["key"], description_md=NEW)
    assert (await found(client, board.instance))["total"] == 1


async def test_only_what_you_can_see(client: AsyncClient, board: Team, db: AsyncSession) -> None:
    await corrected(client, board)
    assert (await found(client, board.viewer))["total"] == 1
    assert (await found(client, board.outsider)) | {"estimate": None} == {
        "total": 0,
        "items": [],
        "estimate": None,
    }
    assert (await client.get(URL, headers={"Authorization": "Bearer nope"})).status_code == 401
    # With a security level it stays out, also for who can see the ticket.
    await db.execute(
        text(
            "with p as (select project_id from tickets limit 1), l as ("
            "insert into security_levels (id, project_id, name, include_participants) "
            "select gen_random_uuid(), project_id, 'Secret', true from p returning id) "
            "update tickets set security_level_id = (select id from l)"
        )
    )
    assert (await found(client, board.instance))["total"] == 0


async def test_how_far_back_and_how_many(
    client: AsyncClient, board: Team, db: AsyncSession
) -> None:
    for title in ("Uno", "Dos", "Tres"):
        await corrected(client, board, title=title)
    listing = await found(client, board.instance, limit=2)
    assert listing["total"] == 3 and [c["title"] for c in listing["items"]] == ["Tres", "Dos"]
    r = await client.get(URL, headers=board.instance.headers, params={"days": 0})
    assert r.status_code == 422
