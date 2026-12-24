"""A flow as a ticket workflow: statuses in the flow's order, a transition per edge."""

from typing import Any

import pytest

from radicle.docket.services.flow_graph import Gate, parse
from radicle.docket.services.flow_workflow import to_workflow
from radicle.platform.errors import ValidationFailed
from tests.unit.test_flow_graph import flow


def test_a_flow_becomes_a_workflow() -> None:
    fw = to_workflow(parse(flow()))
    statuses = [(s.ref, s.name, s.category.value) for s in fw.workflow.statuses]
    assert statuses == [
        ("to_do", "To Do", "todo"),
        ("plan", "Planear", "in_progress"),
        ("build", "Implementar", "in_progress"),
        ("test", "Probar", "in_progress"),
        ("ship", "Publicar", "in_progress"),
        ("done", "Done", "done"),
    ]
    moves = [(t.name, t.from_, t.to) for t in fw.workflow.transitions]
    assert moves == [
        ("Start", "to_do", "plan"),
        ("Go to Implementar", "plan", "build"),
        ("Go to Probar", "build", "test"),
        ("Las pruebas pasan", "test", "ship"),
        ("Fallan", "test", "build"),
        ("Complete", "ship", "done"),
        ("Close", None, "done"),
        ("Reopen", "done", "to_do"),
    ]
    assert fw.loops == {"fallan": 3}
    assert fw.gates["plan"] is Gate.human and fw.gates["test"] is Gate.agent
    assert fw.stages == {"plan": "plan", "build": "build", "test": "test", "ship": "ship"}
    complete = next(t for t in fw.workflow.transitions if t.name == "Complete")
    assert [r.value for r in complete.allowed_resolutions or []] == ["done"]


def test_refs_stay_unique() -> None:
    stages: list[dict[str, Any]] = [
        {"key": "done", "name": "Cerrar caja", "role": "Mónica"},
        {"key": "a-b", "name": "Uno", "role": "Mónica"},
        {"key": "a_b", "name": "Dos", "role": "Mónica"},
    ]
    edges = [
        {"from": "done", "to": "a-b", "port": "out", "when": "Sí"},
        {"from": "done", "to": "a_b", "when": "Sí, otra vez"},
        {"from": "a-b", "to": "a_b", "when": "Sí"},
    ]
    fw = to_workflow(parse({"start": "done", "stages": stages, "edges": edges}))
    refs = [s.ref for s in fw.workflow.statuses]
    assert refs == ["to_do", "done_2", "a_b", "a_b_2", "done"]
    names = [t.ref for t in fw.workflow.transitions]
    assert len(names) == len(set(names)) and "s_2" in names


@pytest.mark.parametrize(
    ("changes", "message"),
    [
        ({"edges": [{"from": "plan", "to": "plan", "max_loops": 2}]}, "back to itself"),
        ({"stages": [{"key": "plan", "name": "x" * 61, "role": "Mónica"}]}, "60"),
        (
            {"stages": [{"key": f"s{i}", "name": f"S{i}", "role": "Mónica"} for i in range(29)]},
            "28",
        ),
    ],
)
def test_flows_fit_in_a_workflow(changes: dict[str, Any], message: str) -> None:
    with pytest.raises(ValidationFailed) as err:
        parse(flow(**{"edges": [], **changes}))
    assert message in err.value.detail
