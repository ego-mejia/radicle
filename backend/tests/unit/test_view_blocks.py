"""The UI block kit (RAD-177): an agent sends only data, and each block checks it."""

from typing import Literal

import pytest

from radicle.platform.errors import ValidationFailed
from radicle.platform.services import view_blocks

BARS = {"type": "bars", "x": ["Mon", "Tue"], "series": [{"name": "Mónica", "values": [2, 3]}]}


def test_the_kit_has_its_blocks_in_five_groups() -> None:
    assert view_blocks.IDS == (
        "tiles", "bars", "line", "barlist", "table", "list", "timeline", "visuals",
        "stepper", "tree", "diff", "pipeline", "waves", "branches", "note", "confirm",
        "tabs",
    )  # fmt: skip
    assert {s.group for s in view_blocks.SPECS} == set(view_blocks.GROUPS)
    for spec in view_blocks.SPECS:
        schema = spec.model.model_json_schema()
        assert schema["properties"]["type"]["const"] == spec.id


def test_a_valid_block_comes_back_with_its_defaults() -> None:
    out = view_blocks.validate(BARS)
    assert out == BARS | {"stacked": False}
    note = view_blocks.validate({"type": "note", "text": "  Ojo  "})
    assert note == {"type": "note", "tone": "info", "text": "Ojo"}


@pytest.mark.parametrize(
    ("block", "where", "says"),
    [
        (
            {"type": "bars", "x": ["Mon"], "series": [{"name": "s", "values": [1, 2]}]},
            "(block)",
            "2 values for 1 labels",
        ),
        ({"type": "tiles", "items": []}, "items", "at least 1"),
        (
            {"type": "table", "columns": [{"key": "who", "label": "Quién"}], "rows": [{"what": 1}]},
            "(block)",
            "not columns: what",
        ),
        ({"type": "list", "tickets": [{"key": "rad-1", "title": "x"}]}, "tickets.0.key", "pattern"),
        (
            {"type": "waves", "waves": [{"label": "1", "tickets": []}]},
            "waves.0.tickets",
            "at least",
        ),
        ({"type": "note", "text": "x", "html": "<b>x</b>"}, "html", "not permitted"),
        ({"type": "chart"}, "(block)", "does not match any of the expected tags"),
    ],
)
def test_a_wrong_block_says_what_and_where(block: dict[str, object], where: str, says: str) -> None:
    with pytest.raises(ValidationFailed) as exc:
        view_blocks.validate(block)
    assert "list_view_blocks" in exc.value.detail
    problem = exc.value.errors[0]
    assert problem["field"] == where and says in problem["message"]


def test_tabs_hold_blocks_but_not_more_tabs_and_trees_stay_shallow() -> None:
    tabs = {"type": "tabs", "tabs": [{"label": "7d", "blocks": [BARS]}]}
    assert view_blocks.validate(tabs)["tabs"][0]["blocks"][0]["type"] == "bars"
    nested = {"type": "tabs", "tabs": [{"label": "x", "blocks": [tabs]}]}
    with pytest.raises(ValidationFailed):
        view_blocks.validate(nested)
    leaf: dict[str, object] = {"label": "hoja"}
    for _ in range(view_blocks.MAX_TREE_DEPTH):
        leaf = {"label": "rama", "children": [leaf]}
    with pytest.raises(ValidationFailed) as exc:
        view_blocks.validate({"type": "tree", "root": leaf})
    assert "deeper than 4 levels" in exc.value.errors[0]["message"]


@pytest.mark.parametrize("lang", ["en", "es"])
def test_every_example_passes_its_schema(lang: Literal["en", "es"]) -> None:
    kit = view_blocks.catalog(lang=lang)
    assert [b["id"] for b in kit] == list(view_blocks.IDS)
    for block in kit:
        assert view_blocks.validate(block["example"])["type"] == block["id"]


def test_catalog_filters_and_refuses_unknown_names() -> None:
    assert [b["id"] for b in view_blocks.catalog(group="actions")] == ["note", "confirm", "tabs"]
    assert [b["id"] for b in view_blocks.catalog(block="tree")] == ["tree"]
    with pytest.raises(ValidationFailed, match="Unknown group 'maps'"):
        view_blocks.catalog(group="maps")
    with pytest.raises(ValidationFailed, match="Unknown block 'chart'"):
        view_blocks.catalog(block="chart")
