"""The numbers of a report's text and the page Radicle builds (RAD-192, ADR 0079)."""

from datetime import date

import pytest

from radicle.docket.public import ReportSource
from radicle.folio.services.convert import to_markdown
from radicle.folio.services.report_doc import (
    Row,
    about_project,
    about_ticket,
    build,
    numbers_in,
    without_source,
)


@pytest.mark.parametrize(
    ("text", "found"),
    [
        ("RAD va a tiempo: 9 de 14 cerrados, faltan 5 para el 4 de enero", ["9", "14", "5"]),
        ("Del 30 de noviembre al 2 de diciembre: 8. RAD-199, v0.2.0 y 2026", ["8"]),
        ("Dec 16 to 23: 12 closed, 37% of Shop 2.0, 1,234.5 h, at 14:30", ["12", "37", "1,234.5"]),
        ("1. Uno\n2. Dos: 7 casos", ["7"]),
        ("Opens in 10ms, 3-4 days, $300 and Q4, 2do, 3f2a", ["10", "3", "4", "300"]),
        ("`x 5` [a](/p?x=33) https://x.test/44\n::waves{project=PA n=8}", []),
        ("```py\nx = 99\n```\n\n```chart type=bar\nBackend, 6\n```", ["6"]),
        ("2026-12-24, 24/12/2026 y 14 y 14", ["14"]),
    ],
)
def test_what_counts_as_a_number(text: str, found: list[str]) -> None:
    assert numbers_in(text, ["Shop 2.0", "Beta"]) == found


def test_the_days_it_covers_are_not_a_number() -> None:
    text = "Se cerraron 13; en los 7 días anteriores, 9. The last 7 days: 2."
    assert numbers_in(text, days=7) == ["13", "9", "2"]
    assert numbers_in(text, days=14) == ["13", "7", "9", "2"]
    assert numbers_in("PA-2 lleva 7 días de atraso", days=7) == ["7"], "what it says of a ticket"


def test_the_answer_goes_first_and_the_sources_last() -> None:
    rows = [
        Row("9", "cerrados", query='project = PA AND milestone = "V1"'),
        Row("2.5", "días de mediana"),
        Row("3", "correos perdidos", ticket="PA-4"),
    ]
    page = to_markdown(build("Va a tiempo.", "- Uno", rows, project="PA", language="es"))
    assert page.startswith("Va a tiempo.\n\n- Uno\n\n## De dónde sale cada número")
    href = "/p/PA/list?q=project%20%3D%20PA%20AND%20milestone%20%3D%20%22V1%22"
    assert f"| **9** | cerrados | [Ver los tickets]({href}) |" in page
    assert "| **2.5** | días de mediana | Lo calcula Radicle |" in page
    assert "PA-4" in page.split("correos perdidos")[1]
    plain = to_markdown(build("It is on time.", "", [], project="PA", language="en"))
    assert plain.strip() == "It is on time."


def test_a_ticket_someone_names_is_the_ticket() -> None:
    text = "**PA-4** waits for PA-7; `PA-4` and [PA-4](/x) stay, and so does PA-9."
    page = build(text, "- PA-7", [], project="PA", language="en", tickets=["PA-4", "PA-7"])
    [first, second] = page["content"]
    assert page["content"][0]["content"][0] == {"type": "ticket", "attrs": {"key": "PA-4"}}
    assert [n["attrs"]["key"] for n in first["content"] if n["type"] == "ticket"] == [
        "PA-4",
        "PA-7",
    ]
    said = "".join(n.get("text", "") for n in first["content"])
    assert said == " waits for ; PA-4 and PA-4 stay, and so does PA-9."
    # The second time, a short link.
    [again] = second["content"][0]["content"][0]["content"]
    assert again["text"] == "PA-7" and again["marks"][-1]["attrs"] == {"href": "/t/PA-7"}


def test_what_goes_under_the_title() -> None:
    week = date(2026, 12, 18), date(2026, 12, 24)
    new_year = date(2026, 12, 28), date(2027, 1, 3)
    assert about_project("PA", *week, "es") == (
        "Cómo va el proyecto PA, del 18 al 24 de diciembre de 2026."
    )
    assert about_project("PA", *new_year, "es").endswith(
        "del 28 de diciembre de 2026 al 3 de enero de 2027."
    )
    assert about_project("PA", *week, "en") == (
        "How the project PA is going, December 18 to 24, 2026."
    )
    assert about_project("PA", *new_year, "en").endswith("December 28, 2026 to January 3, 2027.")
    assert about_ticket("PA-1", "Menu", "en").startswith("What the ticket PA-1 left done")


def test_a_number_without_source() -> None:
    sources = [ReportSource("1,200", "rows"), ReportSource("37 %", "done")]
    assert without_source(["1200", "37", "8"], sources) == ["8"]
