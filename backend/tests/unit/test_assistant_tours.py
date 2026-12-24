import re
from pathlib import Path
from typing import Any

import pytest

from radicle.docket.services.assistant import guide, tours
from radicle.platform.errors import ValidationFailed


def test_clean_keeps_known_targets_and_never_submits() -> None:
    steps = tours.clean(
        [
            {"target": "projects.create", "action": "click", "text": "Open it"},
            {"target": "made.up", "action": "click", "text": "Nope"},
            {"target": "project-form.submit", "action": "click", "text": "Save"},
            {"target": "project-form.key", "action": "dance", "text": "Key"},
            {"target": "project-form.name", "action": "point", "text": "  "},
            "junk",
        ]
    )
    assert [(s.target, s.action) for s in steps] == [
        ("projects.create", "click"),
        ("project-form.submit", "point"),
        ("project-form.key", "point"),
    ]
    assert tours.clean("not a list") == []
    many = [{"target": "radi", "action": "point", "text": "hi"}] * 30
    assert len(tours.clean(many)) == 12
    assert steps[0].view()["page"] == "/"


def test_every_guide_tour_is_valid_in_both_languages() -> None:
    keys = {s.key for s in guide.sections("en")} & {s.key for s in guide.sections("es")}
    for key, rows in tours.GUIDE_TOURS.items():
        assert key in keys, f"no guide section {key}"
        for lang in ("en", "es"):
            assert len(tours.guide_tour(key, lang)) == len(rows), (key, lang)
    assert tours.guide_tour("create-project", "es")[0].text == "Los proyectos viven aquí."


def test_every_target_is_marked_in_the_web_app() -> None:
    """Each catalog target needs a `data-tour` in the frontend, or tours point at nothing."""
    src = Path(__file__).resolve().parents[3] / "frontend" / "src"
    if not src.is_dir():  # pragma: no cover - the backend alone, as in the Docker image
        pytest.skip("frontend sources not available")
    code = "\n".join(p.read_text(encoding="utf-8") for p in src.rglob("*.tsx"))
    marked = set(re.findall(r'data-tour="([\w.-]+)"', code))
    # data-tour={cond ? 'ticket-form.area' : undefined}: every quoted name counts.
    for expression in re.findall(r"data-tour=\{([^}]*)\}", code):
        marked.update(re.findall(r"'([\w.-]+)'", expression))
    # <Tabs tour="settings.tab"> marks each tab as settings.tab.<id>.
    prefixes = set(re.findall(r'\btour="([\w.-]+)"', code))
    missing = [
        key for key in tours.TARGETS if key not in marked and key.rsplit(".", 1)[0] not in prefixes
    ]
    assert not missing, f"Add data-tour to these targets: {missing}"


def test_the_openers_exist_and_can_be_clicked() -> None:
    """A tour someone makes has to click them before showing what is in their dialog."""
    for prefix, by in tours.OPENS.items():
        assert not tours.TARGETS[by].submit
        assert any(name.startswith(prefix) for name in tours.TARGETS), prefix


OPEN = {"target": "projects.create", "action": "click", "text": "Open it"}
NAME = {"target": "project-form.name", "text": " Its **name** "}
MENU = {"target": "nav.approvals", "action": "point", "text": "Here"}


def test_a_tour_someone_writes_is_checked_step_by_step() -> None:
    steps = tours.parse([OPEN, NAME])
    assert steps[1] == tours.Step("project-form.name", "point", "Its **name**")


@pytest.mark.parametrize(
    ("steps", "why"),
    [
        ("nav.approvals", "between 1 and 12 steps"),
        ([], "between 1 and 12 steps"),
        ([MENU] * 13, "between 1 and 12 steps"),
        (["nav.approvals"], "Step 1: it needs a target"),
        ([MENU, MENU | {"target": "nav.aprovals"}], "Step 2: nothing on the screen is called"),
        ([MENU | {"target": "nav.aprovals"}], "Did you mean nav.approvals"),
        ([MENU | {"target": "nav.xyzxyzxyz"}], "Did you mean nav."),
        ([MENU | {"target": "zzz"}], "'zzz'. GET /api/v1/assistant/tour-targets lists them"),
        ([MENU | {"text": " "}], "1 to 400 characters"),
        ([MENU | {"text": "x" * 401}], "1 to 400 characters"),
        ([MENU | {"action": "type"}], "point or click"),
        ([NAME], "Add a step before that clicks projects.create"),
        ([OPEN | {"action": "point"}, NAME], "clicks projects.create"),
        (
            [OPEN, {"target": "project-form.submit", "action": "click", "text": "Save"}],
            "never presses project-form.submit",
        ),
    ],
)
def test_a_step_that_cannot_be_played_says_why(steps: Any, why: str) -> None:
    with pytest.raises(ValidationFailed) as e:
        tours.parse(steps)
    assert e.value.code == "invalid_tour" and why in e.value.detail
