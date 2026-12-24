"""What changed between two versions of a page: block by block, and lists item by item."""

import pytest

from radicle.folio.db.models import FolioVersion
from radicle.folio.services import convert
from radicle.folio.services.parse_markdown import from_markdown
from radicle.folio.services.versions import diff_versions


def ops(old: str, new: str) -> list[tuple[str, str]]:
    before, after = (
        FolioVersion(title="Plan", content_json=from_markdown(md), metadata_={})
        for md in (old, new)
    )
    return [
        (c.op, convert.to_markdown({"type": "doc", "content": [c.block]}).strip())
        for c in diff_versions(before, after).blocks
    ]


@pytest.mark.parametrize(
    ("old", "new", "expected"),
    [
        (
            "1. Uno\n2. Dos",
            "1. Uno\n2. Dos\n3. Tres",
            [("equal", "1. Uno"), ("equal", "2. Dos"), ("added", "3. Tres")],
        ),
        # The ones after it only get another number.
        (
            "1. Uno\n2. Dos",
            "1. Cero\n2. Uno\n3. Dos",
            [("added", "1. Cero"), ("equal", "2. Uno"), ("equal", "3. Dos")],
        ),
        (
            "- [ ] Leer\n- [ ] Probar",
            "- [ ] Leer\n- [x] Probar",
            [("equal", "- [ ] Leer"), ("removed", "- [ ] Probar"), ("added", "- [x] Probar")],
        ),
        (
            "Hola\n\n- Uno",
            "Adiós\n\n- Uno",
            [("removed", "Hola"), ("added", "Adiós"), ("equal", "- Uno")],
        ),
    ],
)
def test_what_changed(old: str, new: str, expected: list[tuple[str, str]]) -> None:
    assert ops(old, new) == expected
