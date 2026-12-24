"""What a SKILL.md says at its top, without a YAML library: the format is a list of texts."""

import json
import re

_KEY = re.compile(r"^([A-Za-z_-]+):[ \t]*(.*)$")


def frontmatter(text: str) -> dict[str, str]:
    """The texts at the top of a SKILL.md: plain, quoted, or a block after | or >."""
    if not text.startswith("---\n") or (end := text.find("\n---", 4)) == -1:
        return {}
    out: dict[str, str] = {}
    block: str | None = None
    for line in text[4:end].splitlines():
        if block and (line.startswith(" ") or not line.strip()):
            out[block] = f"{out[block]} {line.strip()}".strip()
        elif found := _KEY.match(line):
            key, value = found[1], found[2].strip()
            block = key if value[:1] in ("|", ">") or not value else None
            if value.startswith('"'):
                try:
                    value = str(json.loads(value))
                except ValueError:
                    value = value.strip('"')
            out[key] = "" if block else value.strip("'")
        else:
            block = None
    return out
