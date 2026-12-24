"""What Radicle takes from a SkillSpector report (RAD-210, ADR 0081)."""

import asyncio
import json
from collections.abc import Callable, Iterator
from pathlib import Path
from typing import Any

import pytest

from radicle.docket.services import skill_review
from radicle.docket.services.skill_review import Review, read
from radicle.platform.config import get_settings

Fake = Callable[[str], None]


def report(severity: str = "LOW", *issues: tuple[str, str]) -> dict[str, Any]:
    return {
        "execution_successful": True,
        "analysis_completeness": {"is_complete": True},
        "metadata": {"llm_requested": False, "skillspector_version": "2.4.1"},
        "risk_assessment": {"severity": severity},
        "issues": [{"category": c, "severity": s} for c, s in issues],
    }


def test_reads_the_risk_and_the_kinds_of_finding() -> None:
    said = read(
        report(
            "HIGH",
            ("Prompt Injection", "MEDIUM"),
            ("Data Exfiltration", "HIGH"),
            ("Prompt Injection", "LOW"),
        )
    )
    assert said == Review("high", ["data_exfiltration", "prompt_injection"], "SkillSpector 2.4.1")
    assert read(report()) == Review("low", [], "SkillSpector 2.4.1")


@pytest.mark.parametrize(
    "broken",
    [
        {"execution_successful": False},
        {"metadata": {"llm_requested": True, "skillspector_version": "2.4.1"}},
        {"risk_assessment": {"severity": "SAFE"}},
        {"issues": [{"category": "x"}]},
        {"issues": None},
    ],
)
def test_half_a_report_is_no_review(broken: dict[str, Any]) -> None:
    assert read({**report(), **broken}) == Review()


def test_one_that_did_not_get_to_the_end_keeps_what_it_found() -> None:
    part = {"analysis_completeness": {"is_complete": False}}
    said = read({**report("LOW", ("Tool Misuse", "LOW")), **part})
    assert said == Review("partial", ["tool_misuse"], "SkillSpector 2.4.1")
    assert read({**report("HIGH"), **part}).risk == "high"


def test_something_else_is_no_review() -> None:
    assert read([]) == read(None) == Review()


@pytest.fixture
def fake(monkeypatch: pytest.MonkeyPatch, tmp_path: Path) -> Iterator[Fake]:
    """A SkillSpector that is a shell script."""

    def write(script: str) -> None:
        program = tmp_path / "skillspector"
        program.write_text(f"#!/bin/sh\n{script}\n")
        program.chmod(0o755)
        monkeypatch.setenv("RADICLE_SKILLSPECTOR", str(program))
        get_settings.cache_clear()

    yield write
    get_settings.cache_clear()


FILES = {"SKILL.md": "# Hello", "references/a.md": "A"}


def test_runs_it_over_the_files_without_a_model_or_our_keys(
    fake: Fake, monkeypatch: pytest.MonkeyPatch, tmp_path: Path
) -> None:
    monkeypatch.setenv("RADICLE_SECRET_KEY", "not-for-others")
    said = json.dumps(report("CRITICAL", ("Tool Misuse", "CRITICAL")))
    fake(
        f'echo "$@" > {tmp_path}/args; env > {tmp_path}/env; '
        f"for last; do :; done; cat \"$last/references/a.md\" > {tmp_path}/a; echo '{said}'; exit 1"
    )
    found = asyncio.run(skill_review.review(FILES))
    assert found == Review("critical", ["tool_misuse"], "SkillSpector 2.4.1")
    args = (tmp_path / "args").read_text()
    assert args.startswith("scan --no-llm --format json -- ")
    assert not Path(args.split(" -- ")[1].strip()).exists(), "the copy is deleted"
    assert "not-for-others" not in (tmp_path / "env").read_text()
    assert (tmp_path / "a").read_text() == "A"


@pytest.mark.parametrize("script", ["exit 2", "echo not-json", "echo '{}'", "sleep 5"])
def test_one_that_cannot_finish_is_no_review(
    fake: Fake, monkeypatch: pytest.MonkeyPatch, script: str
) -> None:
    monkeypatch.setattr(skill_review, "SECONDS", 0.5)
    fake(script)
    assert asyncio.run(skill_review.review(FILES)) == Review()


def test_a_path_never_leaves_the_folder(fake: Fake) -> None:
    fake("echo '{}'")
    assert asyncio.run(skill_review.review({"../out.md": "x"})) == Review()


def test_without_the_program_nobody_reviewed_it(
    monkeypatch: pytest.MonkeyPatch, tmp_path: Path
) -> None:
    monkeypatch.setenv("RADICLE_SKILLSPECTOR", str(tmp_path / "nope"))
    get_settings.cache_clear()
    assert skill_review.program() is None
    assert asyncio.run(skill_review.review(FILES)) == Review()
    monkeypatch.setenv("RADICLE_SKILLSPECTOR", "")
    monkeypatch.setenv("PATH", "/nowhere")
    monkeypatch.setattr(skill_review, "PLACES", (str(tmp_path),))
    get_settings.cache_clear()
    assert skill_review.program() is None
    program = tmp_path / "skillspector"
    program.write_text("#!/bin/sh\n")
    program.chmod(0o755)
    assert skill_review.program() == str(program)
    get_settings.cache_clear()
