"""Reviews the text of a skill with NVIDIA's SkillSpector, when this computer has it (ADR 0081).

It is a program apart, like Ollama: it brings libraries to call language models, which Radicle
never does. It runs with --no-llm, over a folder that is deleted at the end, without this
process's keys, and nothing of the skill is run."""

import asyncio
import json
import os
import re
import shutil
import tempfile
from collections.abc import Mapping
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

from radicle.docket.core.skill_packs import PARTIAL, RISKS, UNREVIEWED
from radicle.platform.config import get_settings

SECONDS = 120.0
MAX_REPORT = 20_000_000
# Where uv, pipx and Homebrew leave programs: the Mac app starts without the terminal's PATH.
PLACES = ("~/.local/bin", "/opt/homebrew/bin", "/usr/local/bin")


@dataclass(frozen=True)
class Review:
    risk: str = UNREVIEWED
    found: list[str] = field(default_factory=list)  # the kinds of finding, most severe first
    reviewer: str | None = None  # the program and its version


def program() -> str | None:
    """Where SkillSpector is, or None when this computer doesn't have it."""
    if chosen := get_settings().skillspector:
        return shutil.which(chosen)
    places = [os.environ.get("PATH", ""), *(str(Path(p).expanduser()) for p in PLACES)]
    return shutil.which("skillspector", path=os.pathsep.join(places))


def _write(root: Path, files: Mapping[str, str]) -> None:
    root.mkdir()
    root = root.resolve()
    for path, content in files.items():
        target = (root / path).resolve()
        if not target.is_relative_to(root):
            raise ValueError(path)
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_text(content, encoding="utf-8")


async def _run(found: str, folder: Path) -> bytes | None:
    process = await asyncio.create_subprocess_exec(
        found,
        *("scan", "--no-llm", "--format", "json", "--", str(folder)),
        stdin=asyncio.subprocess.DEVNULL,
        stdout=asyncio.subprocess.PIPE,
        stderr=asyncio.subprocess.DEVNULL,
        cwd=folder.parent,
        env={"PATH": "/usr/bin:/bin", "HOME": str(folder.parent), "LANG": "C.UTF-8"},
    )
    try:
        out, _ = await asyncio.wait_for(process.communicate(), SECONDS)
    except TimeoutError:
        return None
    finally:
        if process.returncode is None:
            process.kill()
            await process.wait()
    # 1 is a finished review with findings; 2, one that could not finish.
    return out if process.returncode in (0, 1) and len(out) < MAX_REPORT else None


def read(report: Any) -> Review:
    """What the report says. One that didn't get to the end counts for what it found, never as a
    clean one; anything else is no review."""
    try:
        if (
            report["execution_successful"] is not True
            or report["metadata"]["llm_requested"] is not False
        ):
            return Review()
        risk = str(report["risk_assessment"]["severity"]).lower()
        worst: dict[str, int] = {}
        for issue in report["issues"]:
            kind = re.sub(r"[^a-z]+", "_", str(issue["category"]).lower()).strip("_")
            worst[kind] = max(worst.get(kind, 0), RISKS.index(str(issue["severity"]).lower()))
        found = sorted(worst, key=lambda kind: (-worst[kind], kind))
        version = str(report["metadata"]["skillspector_version"])
        if risk not in RISKS:
            return Review()
        if risk == "low" and report["analysis_completeness"]["is_complete"] is not True:
            risk = PARTIAL
        return Review(risk, found, f"SkillSpector {version}"[:60])
    except (KeyError, TypeError, ValueError):
        return Review()


async def review(files: Mapping[str, str]) -> Review:
    """One skill, by its files. Without SkillSpector, or if it can't finish, nobody reviewed it."""
    found = program()
    if found is None:
        return Review()
    with tempfile.TemporaryDirectory(prefix="radicle-skill-") as root:
        folder = Path(root, "skill")
        try:
            _write(folder, files)
            out = await _run(found, folder)
            return read(json.loads(out)) if out else Review()
        except (OSError, ValueError):
            return Review()
