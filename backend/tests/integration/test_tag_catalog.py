"""Tag catalog: inherited from the template, extended by the project, and who may edit."""

from httpx import AsyncClient

from tests.conftest import Team, new_ticket

API = "/api/v1"
QUICK = {
    "tag": "quick-fix",
    "description": "Arreglo chico y puntual",
    "rules": ["estimado de 2 h o menos", "sin cambio de diseño"],
}
SIMPLE = {"tag": "simple", "description": "Hasta 4 h", "rules": ["estimate_hours <= 4"]}


async def software(client: AsyncClient, team: Team, catalog: list[dict]) -> dict:
    """A template with this catalog, and project PB linked to it."""
    r = await client.post(f"{API}/templates", headers=team.instance.headers, json={"name": "SW"})
    template = r.json()
    r = await client.patch(
        f"{API}/templates/{template['id']}",
        headers=team.instance.headers,
        json={"config": {**template["config"], "tag_catalog": catalog}},
    )
    assert r.status_code == 200, r.text
    r = await client.post(
        f"{API}/projects",
        headers=team.instance.headers,
        json={"key": "PB", "name": "B", "template_id": template["id"]},
    )
    assert r.status_code == 201, r.text
    return r.json()["template"] | {"config": template["config"]}


async def get(client: AsyncClient, team: Team, key: str = "PB") -> dict:
    r = await client.get(f"{API}/projects/{key}/tag-catalog", headers=team.instance.headers)
    assert r.status_code == 200, r.text
    return r.json()


async def put(client: AsyncClient, team: Team, entries: list[dict], **extra: object):
    return await client.put(
        f"{API}/projects/PB/tag-catalog",
        headers=team.instance.headers,
        json={"entries": entries, **extra},
    )


async def test_catalog_inherits_and_adds_own(client: AsyncClient, team: Team) -> None:
    template = await software(client, team, [QUICK, {**SIMPLE, "tag": "#Simple"}])
    catalog = await get(client, team)
    assert catalog["template"] == "SW" and catalog["own"] == []
    assert [(e["tag"], e["source"]) for e in catalog["entries"]] == [
        ("quick-fix", "template"),
        ("simple", "template"),
    ]

    infra = {"tag": "infra", "description": "Base técnica", "rules": ["  ", "migraciones"]}
    mine = {"tag": "simple", "description": "Hasta 3 h", "rules": ["estimate_hours <= 3"]}
    r = await put(client, team, [infra, mine])
    assert r.status_code == 200, r.text
    assert [(e["tag"], e["source"], e["description"]) for e in r.json()["entries"]] == [
        ("quick-fix", "template", "Arreglo chico y puntual"),
        ("simple", "project", "Hasta 3 h"),
        ("infra", "project", "Base técnica"),
    ]
    assert r.json()["own"][0]["rules"] == ["migraciones"]

    # Merge: the same tag updates, a new one goes last, the rest stays.
    r = await put(client, team, [{**infra, "description": "Infra"}, QUICK], mode="merge")
    assert [(e["tag"], e["description"]) for e in r.json()["own"]] == [
        ("infra", "Infra"),
        ("simple", "Hasta 3 h"),
        ("quick-fix", "Arreglo chico y puntual"),
    ]

    # A template change reaches the linked project at once.
    await client.patch(
        f"{API}/templates/{template['id']}",
        headers=team.instance.headers,
        json={"config": {**template["config"], "tag_catalog": [{"tag": "maqueta"}]}},
    )
    h = team.instance.headers
    await client.post(f"{API}/projects/PB/areas", headers=h, json={"name": "Web"})
    body = {"type": "task", "title": "x", "area": "Web", "tags": ["infra", "maqueta"]}
    r = await client.post(f"{API}/projects/PB/tickets", headers=h, json=body)
    assert r.status_code == 201, r.text
    entries = (await get(client, team))["entries"]
    assert [(e["tag"], e["source"], e["tickets"]) for e in entries] == [
        ("maqueta", "template", 1),
        ("infra", "project", 1),
        ("simple", "project", 0),
        ("quick-fix", "project", 0),
    ]

    # Detached, the project keeps a copy and stops following the template.
    r = await client.post(f"{API}/projects/PB/detach", headers=team.instance.headers)
    assert r.status_code == 200, r.text
    catalog = await get(client, team)
    assert catalog["template"] is None
    assert [e["tag"] for e in catalog["own"]] == ["maqueta", "infra", "simple", "quick-fix"]

    r = await client.post(
        f"{API}/projects/PB/save-as-template", headers=team.instance.headers, json={"name": "B2"}
    )
    assert [e["tag"] for e in r.json()["config"]["tag_catalog"]][:2] == ["maqueta", "infra"]
    r = await client.post(
        f"{API}/projects",
        headers=team.instance.headers,
        json={"key": "PC", "name": "C", "template_id": r.json()["id"], "template_mode": "detached"},
    )
    pc = await get(client, team, "PC")
    assert pc["template"] is None and len(pc["own"]) == 4
    assert all(e["source"] == "project" for e in pc["entries"])


async def test_catalog_errors(client: AsyncClient, team: Team) -> None:
    await software(client, team, [])
    cases = [
        ([{"tag": "Quick Fix"}], "entries.0.tag", "Invalid tag 'Quick Fix'"),
        ([QUICK, {"tag": "QUICK-FIX"}], "entries.1.tag", "in the catalog twice"),
        ([{**QUICK, "color": "red"}], "entries.0.color", "Extra inputs"),
        ([{**QUICK, "rules": "corto"}], "entries.0.rules", "valid list"),
        ([{**QUICK, "rules": ["x" * 301]}], "entries.0.rules.0", "at most 300"),
    ]
    for entries, field, detail in cases:
        r = await put(client, team, entries)
        assert r.status_code == 422, (entries, r.text)
        assert r.json()["errors"][0]["field"] == field and detail in r.json()["detail"]
    r = await put(client, team, [QUICK], mode="append")
    assert r.status_code == 422
    template = (await client.get(f"{API}/projects/PB", headers=team.instance.headers)).json()
    r = await client.get(
        f"{API}/templates/{template['template']['id']}", headers=team.instance.headers
    )
    config = {**r.json()["config"], "tag_catalog": [{"tag": "a b"}]}
    r = await client.patch(
        f"{API}/templates/{template['template']['id']}",
        headers=team.instance.headers,
        json={"config": config},
    )
    assert r.status_code == 422 and r.json()["errors"][0]["field"] == "config.tag_catalog.0.tag"


async def test_catalog_permissions(client: AsyncClient, board: Team) -> None:
    team = board
    body = {"entries": [QUICK]}
    for who in (team.member, team.viewer, team.agent):
        r = await client.put(f"{API}/projects/PA/tag-catalog", headers=who.headers, json=body)
        assert r.status_code == 403, r.text
    r = await client.put(f"{API}/projects/PA/tag-catalog", headers=team.admin.headers, json=body)
    assert r.status_code == 200, r.text
    await new_ticket(client, team.admin, title="Uno", tags=["quick-fix"])
    r = await client.get(f"{API}/projects/PA/tag-catalog", headers=team.viewer.headers)
    assert r.status_code == 200 and r.json()["entries"][0]["tickets"] == 1
    r = await client.get(f"{API}/projects/PA/tag-catalog", headers=team.outsider.headers)
    assert r.status_code in (403, 404)
    r = await client.get(f"{API}/audit?action=project.tag_catalog", headers=team.instance.headers)
    details = r.json()["items"][0]["details"]
    assert details["before"] == {"entries": []}
    assert details["after"]["entries"][0]["tag"] == "quick-fix"


async def test_suggest_tags_from_checked_rules(client: AsyncClient, team: Team) -> None:
    bug = {
        "tag": "bug-chico",
        "description": "Bug corto",
        "rules": ["type = bug", *SIMPLE["rules"]],
    }
    infra = {"tag": "infra", "rules": ["text ~ postgres OR text ~ docker"]}
    entries = [QUICK, SIMPLE, bug, infra]
    r = await client.put(
        f"{API}/projects/PA/tag-catalog", headers=team.admin.headers, json={"entries": entries}
    )
    assert [e["checked"] for e in r.json()["entries"]] == [
        [False, False],
        [True],
        [True, True],
        [True],
    ]
    url = f"{API}/projects/PA/tag-catalog/suggest"
    draft = {
        "title": "Postgres se reinicia solo",
        "type": "bug",
        "estimate_hours": 3,
        "tags": ["#INFRA"],
    }
    r = await client.post(url, headers=team.member.headers, json=draft)
    assert r.status_code == 200, r.text
    result = r.json()
    assert result["suggested"] == ["simple", "bug-chico"]  # infra is already on it
    assert [(t["tag"], t["suggested"]) for t in result["tags"]] == [
        ("quick-fix", False),
        ("simple", True),
        ("bug-chico", True),
        ("infra", True),
    ]
    assert result["tags"][0]["rules"][0] == {
        "text": "estimado de 2 h o menos",
        "checked": False,
        "holds": None,
    }
    r = await client.post(url, headers=team.member.headers, json={"title": "Sin estimado"})
    assert r.json()["suggested"] == [] and r.json()["tags"][1]["rules"][0]["holds"] is None

    r = await client.post(url, headers=team.member.headers, json={"priority": "urgent"})
    assert r.status_code == 422 and r.json()["errors"][0]["field"] == "priority"
    r = await client.post(url, headers=team.outsider.headers, json={})
    assert r.status_code in (403, 404)


async def test_rql_values_carry_tag_descriptions(client: AsyncClient, board: Team) -> None:
    body = {"entries": [QUICK, {"tag": "infra"}]}
    await client.put(f"{API}/projects/PA/tag-catalog", headers=board.admin.headers, json=body)
    await new_ticket(client, board.member, tags=["legacy", "infra"])
    r = await client.get(f"{API}/search/fields?project=PA", headers=board.viewer.headers)
    values = r.json()["values"]
    assert values["tags"] == ["quick-fix", "infra", "legacy"]
    assert values["tag_descriptions"] == {"quick-fix": "Arreglo chico y puntual"}
