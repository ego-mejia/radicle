"""Grade the answers to the cases: python3 tests/check.py answers.json

answers.json is {"name of the case": "the text written for it"}. It says how many pass and why
the others do not. Without an answer, a case fails.
"""

import json
import re
import sys
from pathlib import Path
from typing import Any


def problems(case: dict[str, Any], answer: str) -> list[str]:
    if not answer.strip():
        return ["no answer"]
    flags = re.IGNORECASE | re.MULTILINE
    found = [f"lacks /{p}/" for p in case.get("must", []) if not re.search(p, answer, flags)]
    found += [f"has /{p}/" for p in case.get("never", []) if re.search(p, answer, flags)]
    words, most = len(answer.split()), case.get("max_words")
    if most and words > most:
        found.append(f"{words} words, at most {most}")
    return found


def grade(cases: list[dict[str, Any]], answers: dict[str, str]) -> list[tuple[str, list[str]]]:
    return [(c["name"], problems(c, answers.get(c["name"], ""))) for c in cases]


if __name__ == "__main__":
    here = Path(__file__).resolve().parent
    cases = json.loads((here / "cases.json").read_text(encoding="utf-8"))
    results = grade(cases, json.loads(Path(sys.argv[1]).read_text(encoding="utf-8")))
    for name, wrong in results:
        print(f"{'FAIL' if wrong else 'ok  '} {name}{': ' + '; '.join(wrong) if wrong else ''}")
    print(f"{sum(not wrong for _, wrong in results)}/{len(results)}")
