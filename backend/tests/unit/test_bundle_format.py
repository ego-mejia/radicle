"""The .radicle file (ADR 0054): manifest first, then the files as they are."""

import io
import json
import zipfile

from radicle import __version__
from radicle.docket.services import bundle_format


def test_pack_puts_the_manifest_first() -> None:
    meta = bundle_format.manifest("skill", "Diagrams", 2, [{"kind": "skill", "ref": "diagrams"}])
    files = [("skills/diagrams/SKILL.md", "# Diagrams\n"), ("skills/diagrams/a.py", "x = 1")]
    with zipfile.ZipFile(io.BytesIO(bundle_format.pack(meta, files))) as zf:
        assert zf.namelist() == [
            "manifest.json",
            "skills/diagrams/SKILL.md",
            "skills/diagrams/a.py",
        ]
        assert zf.read("skills/diagrams/SKILL.md").decode() == "# Diagrams\n"
        manifest = json.loads(zf.read("manifest.json"))
    assert manifest["format"] == "radicle" and manifest["format_version"] == 1
    assert manifest["radicle_version"] == __version__
    assert (manifest["kind"], manifest["name"], manifest["version"]) == ("skill", "Diagrams", 2)
    assert manifest["contents"] == [{"kind": "skill", "ref": "diagrams"}]
