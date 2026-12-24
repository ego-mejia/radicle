"""The Help page (RAD-184): a card per feature with its tour, and what each person has seen."""

from httpx import AsyncClient

from radicle.docket.services.assistant import features, guide, tours
from tests.conftest import Team

API = "/api/v1/assistant/features"


async def cards(client: AsyncClient, headers: dict[str, str], lang: str = "en") -> dict:
    r = await client.get(API, headers=headers, params={"language": lang})
    assert r.status_code == 200, r.text
    return {f["key"]: f for f in r.json()["items"]}


async def test_a_card_per_feature_in_both_languages(client: AsyncClient, team: Team) -> None:
    i = team.instance.headers
    en, es = await cards(client, i), await cards(client, i, "es")
    assert list(en) == list(es) == [f["key"] for f in features.FEATURES]
    assert en["planning"]["title"] == "Planning" and es["planning"]["title"] == "Planeación"
    assert es["planning"]["tour"][0] == {
        "target": "nav.planning",
        "action": "click",
        "page": "/planning",
        "text": "Los milestones de todos tus proyectos, juntos.",
    }
    assert all(len(c["tour"]) > 1 for c in en.values())
    # Radi's chat plays the same tour when you ask him about it.
    sections = {s.key for s in guide.sections("en")}
    assert {f["guide"] for f in features.FEATURES} <= sections & set(tours.GUIDE_TOURS)


async def test_marks_what_each_person_has_seen(client: AsyncClient, team: Team) -> None:
    v = team.viewer.headers
    r = await client.patch("/api/v1/me/preferences", headers=v, json={"theme": "dark"})
    assert r.status_code == 200
    for key in ("board", "docs", "board"):
        assert (await client.put(f"{API}/{key}/seen", headers=v)).status_code == 204
    assert {k for k, c in (await cards(client, v)).items() if c["seen"]} == {"board", "docs"}
    assert not any(c["seen"] for c in (await cards(client, team.member.headers)).values())
    # It shares the row of the preferences, which stay as they were.
    prefs = (await client.get("/api/v1/me/preferences", headers=v)).json()
    assert prefs["theme"] == "dark" and "help_seen" not in prefs


async def test_only_what_you_can_do_and_only_known_ones(client: AsyncClient, team: Team) -> None:
    admin = {"projects", "people"}
    assert admin <= set(await cards(client, team.instance.headers))
    assert not admin & set(await cards(client, team.viewer.headers))
    r = await client.put(f"{API}/magic/seen", headers=team.viewer.headers)
    assert r.status_code == 404 and "planning" in r.json()["detail"]
    anonymous = AsyncClient(transport=client._transport, base_url="http://test")
    assert (await anonymous.get(API)).status_code == 401
