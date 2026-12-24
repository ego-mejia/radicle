"""Grade the answers to the cases: python3 tests/check.py answers.json

answers.json is {"name of the case": "the report written for it"}. A report is direct when its
first sentence has the answer and it says nothing that says nothing; it is right when every
number is one of the data. Without an answer, a case fails.
"""

import json
import re
import sys
from pathlib import Path
from typing import Any

FILLER = [
    "this week the team",
    "in this (period|report)",
    "good progress",
    "important initiatives",
    "in conclusion",
    "successfully",
    "en (esta semana|este periodo) el equipo",
    "este reporte",
    "a continuaci[oó]n",
    "se avanz[oó]",
    "en conclusi[oó]n",
    "se procedi[oó]",
    "exitosamente",
]
KEY = re.compile(r"\b[A-Z][A-Z0-9]+-\d+\b")
NUMBER = re.compile(r"\d+(?:[.,]\d+)*")


def first_sentence(text: str) -> str:
    """The title or the first sentence, without the marks of Markdown."""
    plain = re.sub(r"[*_#>`]", "", text).strip()
    return re.split(r"(?<=[.!?])\s|\n", plain, maxsplit=1)[0]


def problems(case: dict[str, Any], answer: str) -> list[str]:
    if not answer.strip():
        return ["no answer"]
    flags = re.IGNORECASE | re.MULTILINE
    start = first_sentence(answer)
    found = [f"does not start with /{p}/" for p in case["first"] if not re.search(p, start, flags)]
    found += [f"lacks /{p}/" for p in case.get("must", []) if not re.search(p, answer, flags)]
    never = [*case.get("never", []), *FILLER]
    found += [f"has /{p}/" for p in never if re.search(p, answer, flags)]
    said = dict.fromkeys(NUMBER.findall(KEY.sub(" ", answer)))
    found += [f"{n} is not in the data" for n in said if n not in case["numbers"]]
    words, most = len(answer.split()), case["max_words"]
    if words > most:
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
