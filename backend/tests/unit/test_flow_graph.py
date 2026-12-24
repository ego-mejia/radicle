"""Flow definitions: shape, graph rules and their actionable errors."""

from typing import Any

import pytest

from radicle.docket.services.flow_graph import Gate, parse
from radicle.platform.errors import ValidationFailed


def flow(**changes: Any) -> dict[str, Any]:
    """Plan, build, test; failing tests go back to build at most three times."""
    body: dict[str, Any] = {
        "start": "plan",
        "stages": [
            {"key": "plan", "name": "Planear", "role": "Líder técnico", "gate": "human"},
            {
                "key": "build",
                "name": "Implementar",
                "agent": "rayo",
                "deliverable": "Un PR con pruebas",
                "skills": ["calibrated-estimate"],
                "budget": {"minutes": 60},
                "max_minutes": 120,
                "position": {"x": 240, "y": 80},
            },
            {
                "key": "test",
                "name": "Probar",
                "agent": "lupa",
                "gate": "agent",
                "ports": {"in": ["in"], "out": ["pass", "fail"]},
            },
            {"key": "ship", "name": "Publicar", "role": "Mónica"},
        ],
        "edges": [
            {"from": "plan", "to": "build"},
            {"from": "build", "to": "test"},
            {"from": "test", "to": "ship", "port": "pass", "when": "Las pruebas pasan"},
            {"from": "test", "to": "build", "port": "fail", "when": "Fallan", "max_loops": 3},
        ],
    }
    body.update(changes)
    return body


def test_a_valid_flow_gets_its_defaults() -> None:
    d = parse(flow())
    plan = d.stage("plan")
    assert plan.gate is Gate.human and plan.deliverable == "" and plan.skills == []
    assert plan.ports.in_ == ["in"] and plan.ports.out == ["out"]
    dumped = d.dump()
    assert dumped["edges"][3] == {
        "from": "test",
        "to": "build",
        "port": "fail",
        "when": "Fallan",
        "max_loops": 3,
    }
    assert dumped["stages"][2]["ports"] == {"in": ["in"], "out": ["pass", "fail"]}
    assert dumped["stages"][1]["budget"] == {"minutes": 60, "tokens": None}
    # What it dumps parses again to the same thing.
    assert parse(dumped).dump() == dumped


def test_a_single_stage_is_a_flow() -> None:
    d = parse({"start": "a", "stages": [{"key": "a", "name": "Hacerlo", "role": "dev"}]})
    assert [s.key for s in d.stages] == ["a"] and d.edges == []


def _stages(*changes: dict[str, Any]) -> list[dict[str, Any]]:
    stages = flow()["stages"]
    for i, change in enumerate(changes):
        stages[i] = {**stages[i], **change}
    return stages


BROKEN: list[tuple[str, dict[str, Any], str]] = [
    ("shape", {"stages": []}, "definition.stages"),
    ("bad gate", {"stages": _stages({"gate": "robot"})}, "definition.stages.0.gate"),
    ("bad key", {"stages": _stages({"key": "Plan It"})}, "definition.stages.0.key"),
    ("unknown field", {"color": "lime"}, "definition.color"),
    ("duplicate key", {"stages": _stages({}, {"key": "plan"})}, "definition.stages.1.key"),
    ("duplicate name", {"stages": _stages({}, {"name": "planear"})}, "definition.stages.1.name"),
    ("reserved name", {"stages": _stages({"name": "Done"})}, "definition.stages.0.name"),
    ("nobody does it", {"stages": _stages({"role": None})}, "definition.stages.0.role"),
    ("start", {"start": "nope"}, "start"),
]


@pytest.mark.parametrize(("case", "changes", "field"), BROKEN, ids=[c[0] for c in BROKEN])
def test_shape_and_stage_errors(case: str, changes: dict[str, Any], field: str) -> None:
    with pytest.raises(ValidationFailed) as err:
        parse(flow(**changes))
    assert err.value.code == "invalid_flow"
    assert err.value.errors[0]["field"] == field


def _edges(*extra: dict[str, Any], drop: int | None = None) -> list[dict[str, Any]]:
    edges = [e for i, e in enumerate(flow()["edges"]) if i != drop]
    return [*edges, *extra]


GRAPHS: list[tuple[str, list[dict[str, Any]], str]] = [
    ("unknown stage", _edges({"from": "ship", "to": "nowhere"}), "is not a stage"),
    ("unknown port", _edges({"from": "plan", "to": "test", "port": "fail"}), "no out port"),
    ("repeated edge", _edges({"from": "plan", "to": "build"}), "repeats another edge"),
    ("loop without limit", _edges({"from": "ship", "to": "plan"}, drop=None), "max_loops"),
    ("unreachable", _edges(drop=2), "reaches: ship"),
    (
        "two defaults",
        _edges({"from": "plan", "to": "test"}),
        "2 ways out without a condition",
    ),
    (
        "same condition twice",
        _edges({"from": "test", "to": "plan", "port": "fail", "when": "fallan", "max_loops": 1}),
        "same condition",
    ),
]


@pytest.mark.parametrize(("case", "edges", "says"), GRAPHS, ids=[c[0] for c in GRAPHS])
def test_graph_errors(case: str, edges: list[dict[str, Any]], says: str) -> None:
    with pytest.raises(ValidationFailed) as err:
        parse(flow(edges=edges))
    assert err.value.code == "invalid_flow"
    assert says in err.value.detail


def test_a_flow_that_never_ends() -> None:
    stages = [{"key": "a", "name": "A", "role": "dev"}, {"key": "b", "name": "B", "role": "qa"}]
    edges = [{"from": "a", "to": "b"}, {"from": "b", "to": "a", "max_loops": 2}]
    with pytest.raises(ValidationFailed) as err:
        parse({"start": "a", "stages": stages, "edges": edges})
    assert "never ends" in err.value.detail
