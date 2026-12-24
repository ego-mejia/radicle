"""The UI block kit (RAD-177): anyone signed in reads the blocks, their schemas and examples."""

from httpx import AsyncClient

from radicle.platform.services import view_blocks
from tests.conftest import Team

API = "/api/v1/view-blocks"


async def test_lists_the_kit_with_schemas_and_examples(client: AsyncClient, team: Team) -> None:
    r = await client.get(API, headers=team.agent.headers)
    assert r.status_code == 200, r.text
    body = r.json()
    assert body["groups"] == list(view_blocks.GROUPS)
    assert [b["id"] for b in body["items"]] == list(view_blocks.IDS)
    tiles = body["items"][0]
    assert tiles["group"] == "numbers" and tiles["description"]
    assert tiles["schema"]["properties"]["type"]["const"] == "tiles"
    assert view_blocks.validate(tiles["example"])["items"][0]["value"] == 30


async def test_filters_by_group_block_and_language(client: AsyncClient, team: Team) -> None:
    flows = (await client.get(API, headers=team.admin.headers, params={"group": "flows"})).json()
    expected = ["stepper", "tree", "diff", "pipeline", "waves", "branches"]
    assert [b["id"] for b in flows["items"]] == expected
    one = await client.get(API, headers=team.admin.headers, params={"block": "note", "lang": "es"})
    assert [b["id"] for b in one.json()["items"]] == ["note"]
    english = (await client.get(API, headers=team.admin.headers, params={"block": "note"})).json()
    assert one.json()["items"][0]["example"] != english["items"][0]["example"]


async def test_unknown_group_or_block_says_what_is_valid(client: AsyncClient, team: Team) -> None:
    r = await client.get(API, headers=team.admin.headers, params={"group": "maps"})
    assert r.status_code == 422
    assert "Unknown group 'maps'" in r.json()["detail"] and "flows" in r.json()["detail"]
    r = await client.get(API, headers=team.admin.headers, params={"block": "chart"})
    assert r.status_code == 422 and "pipeline" in r.json()["detail"]
    r = await client.get(API, headers=team.admin.headers, params={"lang": "fr"})
    assert r.status_code == 422


async def test_needs_a_signed_in_user_or_agent(client: AsyncClient) -> None:
    r = await client.get(API)
    assert r.status_code == 401
