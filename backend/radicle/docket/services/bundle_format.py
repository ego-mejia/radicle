"""The .radicle file (ADR 0054): a zip with manifest.json and the files as they are.

No database here: build a file, read one back with every guard an upload needs (size, zip
bombs, paths that try to leave the file), and never let a secret in or out.
"""

import io
import json
import re
import zipfile
import zlib
from dataclasses import dataclass
from typing import Any

from radicle import __version__
from radicle.docket.db.models import utcnow
from radicle.platform.errors import ProblemError, ValidationFailed

FORMAT = "radicle"
FORMAT_VERSION = 1
MEDIA_TYPE = "application/vnd.radicle+zip"
MANIFEST = "manifest.json"
KINDS = ("agent", "skill", "prompt", "view", "tour")

# Limits on reading a file (ADR 0054, D6).
MAX_BYTES = 5 * 1024 * 1024  # the .radicle file itself
MAX_ENTRIES = 300
MAX_ENTRY = 1024 * 1024  # one file, unzipped
MAX_TOTAL = 10 * 1024 * 1024  # every file, unzipped
MAX_RATIO = 100  # unzipped / zipped, for files over 64 KB
_RATIO_FROM = 64 * 1024
_SYMLINK = 0o120000

# What looks like a secret. A .radicle file never carries one (ADR 0054, D3).
_SECRETS = (
    ("a Radicle token", re.compile(r"\brdc_[0-9A-Za-z]{40}\b")),
    ("a private key", re.compile(r"-----BEGIN [A-Z ]*PRIVATE KEY-----")),
    ("an Anthropic key", re.compile(r"\bsk-ant-[0-9A-Za-z_-]{20,}")),
    ("an OpenAI key", re.compile(r"\bsk-(?:proj-)?[0-9A-Za-z_-]{32,}")),
    ("a GitHub token", re.compile(r"\b(?:gh[pousr]_[0-9A-Za-z]{36}|github_pat_\w{40,})")),
    ("an AWS key", re.compile(r"\bAKIA[0-9A-Z]{16}\b")),
    ("a Slack token", re.compile(r"\bxox[abprs]-[0-9A-Za-z-]{10,}")),
    ("a Google key", re.compile(r"\bAIza[0-9A-Za-z_-]{35}\b")),
)

File = tuple[str, str]  # (path, content)


class BundleTooLarge(ProblemError):
    status = 413
    code = "bundle_too_large"


@dataclass(frozen=True)
class Bundle:
    manifest: dict[str, Any]
    files: dict[str, str]  # path -> text, manifest.json left out


def _invalid(message: str, code: str = "invalid_bundle") -> ValidationFailed:
    return ValidationFailed(message, code=code, errors=[{"field": "file", "message": message}])


def check_secrets(path: str, content: str) -> None:
    for what, pattern in _SECRETS:
        if pattern.search(content):
            raise ValidationFailed(
                f"{path} looks like it holds {what}. A .radicle file never carries secrets: "
                "take it out and try again.",
                code="bundle_has_secret",
                errors=[{"field": "file", "message": f"{path}: {what}"}],
            )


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
    """manifest.json first, then each file as it is. Refuses a file that holds a secret."""
    text = json.dumps(meta, ensure_ascii=False, indent=2) + "\n"
    for path, content in [(MANIFEST, text), *files]:
        check_secrets(path, content)
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED) as zf:
        zf.writestr(MANIFEST, text)
        for path, content in files:
            zf.writestr(path, content)
    return buf.getvalue()


def _safe_path(name: str) -> str | None:
    """The entry's path; None for noise a zip tool adds. Refuses one that leaves the file."""
    parts = name.split("/")
    if (
        "\\" in name
        or re.match(r"^[A-Za-z]:", name)
        or any(ord(c) < 32 for c in name)
        or any(p in ("", ".", "..") for p in parts)
    ):
        raise _invalid(f"'{name}' is not a safe path inside a .radicle file.", "unsafe_path")
    if parts[0] == "__MACOSX" or any(p.startswith(".") for p in parts):
        return None
    return name


def _read(archive: zipfile.ZipFile) -> dict[str, str]:
    entries = [i for i in archive.infolist() if not i.is_dir()]
    if len(entries) > MAX_ENTRIES:
        raise _invalid(f"The file has {len(entries)} files; a .radicle file holds {MAX_ENTRIES}.")
    files: dict[str, str] = {}
    total = 0
    for info in entries:
        path = _safe_path(info.filename)
        if path is None:
            continue
        if path in files:
            raise _invalid(f"{path} is in the file twice.")
        if info.flag_bits & 0x1:
            raise _invalid(f"{path} is encrypted. Export it again without a password.")
        if (info.external_attr >> 16) & 0o170000 == _SYMLINK:
            raise _invalid(f"{path} is a link. A .radicle file holds only files.", "unsafe_path")
        big = info.file_size > _RATIO_FROM
        if big and info.file_size > MAX_RATIO * max(info.compress_size, 1):
            raise _invalid(f"{path} expands too much to be a real file.", "zip_bomb")
        with archive.open(info) as f:
            raw = f.read(MAX_ENTRY + 1)  # never trust the size in the header
        if len(raw) > MAX_ENTRY:
            raise _invalid(f"{path} is over {MAX_ENTRY // 1024} KB unzipped.")
        total += len(raw)
        if total > MAX_TOTAL:
            raise _invalid(f"The file expands to over {MAX_TOTAL // 1024 // 1024} MB.", "zip_bomb")
        try:
            files[path] = raw.decode("utf-8")
        except UnicodeDecodeError:
            raise _invalid(f"{path} is not text. A .radicle file holds only text.") from None
    return files


def _check_manifest(text: str) -> dict[str, Any]:
    try:
        meta = json.loads(text)
    except ValueError:
        raise _invalid("manifest.json is not valid JSON. Export the file again.") from None
    if not isinstance(meta, dict) or meta.get("format") != FORMAT:
        raise _invalid("This is not a .radicle file: its manifest.json is not Radicle's.")
    number = meta.get("format_version")
    if not isinstance(number, int) or number < 1:
        raise _invalid("manifest.json has no valid format_version. Export the file again.")
    if number > FORMAT_VERSION:
        raise _invalid(
            f"This file uses format v{number}, from Radicle {meta.get('radicle_version')}. "
            f"This Radicle reads up to v{FORMAT_VERSION}: update it and import again.",
            "bundle_too_new",
        )
    contents = meta.get("contents")
    if meta.get("kind") not in KINDS or not (
        isinstance(contents, list) and all(_entry_ok(e) for e in contents)
    ):
        raise _invalid(
            "manifest.json does not say what the file carries: it needs a kind (agent, skill, "
            "prompt, view or tour) and its contents, each with a kind and a ref."
        )
    return meta


def _entry_ok(entry: Any) -> bool:
    if not isinstance(entry, dict):
        return False
    ref = entry.get("ref")
    return entry.get("kind") in KINDS and isinstance(ref, str) and bool(ref)


def unpack(data: bytes) -> Bundle:
    """The manifest and the text files of an uploaded .radicle file, or an actionable error."""
    if len(data) > MAX_BYTES:
        raise BundleTooLarge(
            f"The file is over {MAX_BYTES // 1024 // 1024} MB; a .radicle file is smaller. "
            "Share the skills one by one."
        )
    try:
        with zipfile.ZipFile(io.BytesIO(data)) as archive:
            files = _read(archive)
    except (zipfile.BadZipFile, zlib.error, EOFError, NotImplementedError):
        raise _invalid("This is not a .radicle file, or it is damaged. Export it again.") from None
    text = files.pop(MANIFEST, None)
    if text is None:
        raise _invalid("The file has no manifest.json. Export it again from Radicle.")
    meta = _check_manifest(text)
    for path, content in [(MANIFEST, text), *files.items()]:
        check_secrets(path, content)
    return Bundle(meta, files)
