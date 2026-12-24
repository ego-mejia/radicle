"""What a view may ask for, and what the error says when a block isn't right (RAD-178)."""

from typing import Any

import pytest

from radicle.docket.services import view_spec
from radicle.platform.errors import ValidationFailed


def problem(*blocks: Any) -> str:
    with pytest.raises(ValidationFailed) as e:
        view_spec.parse(list(blocks))
    return e.value.detail


def test_keeps_only_what_someone_chose() -> None:
    raw: list[dict[str, Any]] = [
        {"type": "tiles", "metrics": ["closed", "late"]},
        {"type": "tabs", "tabs": [{"label": "By area", "blocks": [{"type": "barlist"}]}]},
        {"type": "note", "text": "Only of this week", "only": "week"},
    ]
    blocks = view_spec.parse(raw)
    assert view_spec.dump(blocks) == raw
    assert [b.type for b in view_spec.leaves(blocks)] == ["tiles", "barlist", "note"]
    assert blocks[0].compare == "previous"


def test_an_invented_block_answers_with_the_ones_there_are() -> None:
    assert problem({"type": "gauge"}).startswith(
        "blocks.0: there is no block 'gauge'. Blocks: tiles, bars, line, barlist, table, list,"
    )
    assert "say which block it is" in problem({"text": "Hi"})
    assert "only works in the chat" in problem({"type": "confirm", "ask": "Sure?"})


def test_numbers_are_not_taken() -> None:
    said = problem({"type": "tiles", "items": [{"label": "Closed", "value": 3}]})
    assert "blocks.0.items: tiles takes only, title, metrics, compare, query." in said
    assert "not the numbers" in said


def test_every_block_says_what_it_takes() -> None:
    assert {s["id"] for s in view_spec.catalog()} == set(view_spec.MODELS)
    assert all(s["description"] and s["schema"]["properties"] for s in view_spec.catalog())
