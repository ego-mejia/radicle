"""The .radicle file (ADR 0054): a zip with manifest.json and the files as they are.

No database here: build a file.
"""

import io
import json
import zipfile
from typing import Any

from radicle import __version__
from radicle.docket.db.models import utcnow

FORMAT = "radicle"
FORMAT_VERSION = 1
MEDIA_TYPE = "application/vnd.radicle+zip"
MANIFEST = "manifest.json"

File = tuple[str, str]  # (path, content)


def manifest(
    kind: str, name: str, version: int | None, contents: list[dict[str, Any]]
) -> dict[str, Any]:
    """What the file carries: its kind, name and version, and one entry per thing inside."""
    return {
        "format": FORMAT,
        "format_version": FORMAT_VERSION,
        "radicle_version": __version__,
        "exported_at": utcnow().isoformat(),
        "kind": kind,
        "name": name,
        "version": version,
        "contents": contents,
    }


def pack(meta: dict[str, Any], files: list[File]) -> bytes:
    """manifest.json first, then each file as it is."""
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED) as zf:
        zf.writestr(MANIFEST, json.dumps(meta, ensure_ascii=False, indent=2) + "\n")
        for path, content in files:
            zf.writestr(path, content)
    return buf.getvalue()
