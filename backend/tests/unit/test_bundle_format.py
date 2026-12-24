"""The .radicle file (ADR 0054): manifest first, files as they are, never a secret, and a
reader that refuses zip bombs, paths that leave the file and anything over its limits."""

import io
import json
import warnings
import zipfile

import pytest

from radicle import __version__
from radicle.docket.services import bundle_format
from radicle.docket.services.bundle_format import BundleTooLarge, pack, unpack
from radicle.platform.errors import ProblemError, ValidationFailed

# Built at runtime so no secret scanner mistakes these fakes for real leaks.
FAKES = {
    "a Radicle token": "rdc_" + "A1" * 20,
    "a private key": "-----BEGIN OPENSSH " + "PRIVATE KEY-----",
    "an Anthropic key": "sk-ant-" + "a1" * 12,
    "an OpenAI key": "sk-proj-" + "b2" * 20,
    "a GitHub token": "ghp_" + "c3" * 18,
    "an AWS key": "AKIA" + "Q" * 16,
    "a Slack token": "xoxb-" + "1234567890-abc",
    "a Google key": "AIza" + "d" * 35,
}
META = bundle_format.manifest("skill", "Diagrams", 2, [{"kind": "skill", "ref": "diagrams"}])
SKILL = ("skills/diagrams/SKILL.md", "# Diagrams\n")


def raw_zip(*entries: tuple[str | zipfile.ZipInfo, str | bytes], meta: object = META) -> bytes:
    """A zip by hand, for files Radicle would never write."""
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED) as zf, warnings.catch_warnings():
        warnings.simplefilter("ignore")  # duplicate names are the point of one test
        if meta is not None:
            zf.writestr(bundle_format.MANIFEST, json.dumps(meta))
        for name, content in entries:
            zf.writestr(name, content)
    return buf.getvalue()


def refused(data: bytes) -> ProblemError:
    with pytest.raises(ProblemError) as caught:
        unpack(data)
    return caught.value


def test_pack_puts_the_manifest_first_and_reads_back() -> None:
    data = pack(META, [SKILL, ("skills/diagrams/a.py", "x = 1")])
    with zipfile.ZipFile(io.BytesIO(data)) as zf:
        names = zf.namelist()
    assert names == ["manifest.json", "skills/diagrams/SKILL.md", "skills/diagrams/a.py"]
    bundle = unpack(data)
    assert bundle.files == {SKILL[0]: SKILL[1], "skills/diagrams/a.py": "x = 1"}
    meta = bundle.manifest
    assert meta["format"] == "radicle" and meta["format_version"] == 1
    assert meta["radicle_version"] == __version__
    assert (meta["kind"], meta["name"], meta["version"]) == ("skill", "Diagrams", 2)


@pytest.mark.parametrize(("what", "secret"), FAKES.items())
def test_a_secret_never_goes_in_nor_comes_in(what: str, secret: str) -> None:
    with pytest.raises(ValidationFailed) as caught:
        pack(META, [("prompt/PROMPT.md", f"Use {secret} to log in.")])
    assert caught.value.code == "bundle_has_secret"
    assert "prompt/PROMPT.md" in caught.value.detail and what in caught.value.detail
    error = refused(raw_zip(("skills/diagrams/env.md", secret), SKILL))
    assert error.code == "bundle_has_secret" and "skills/diagrams/env.md" in error.detail


def test_words_that_only_look_alike_pass() -> None:
    text = "Ask for a token in Admin. rdc_short, sk-ant-x, AKIA and ghp_ are prefixes."
    bundle_format.check_secrets("SKILL.md", text)


@pytest.mark.parametrize(
    "name", ["../evil.md", "/etc/passwd", "skills\\a.md", "C:/x.md", "a/./b.md", "a//b", "a\x01b"]
)
def test_a_path_that_leaves_the_file_is_refused(name: str) -> None:
    error = refused(raw_zip((name, "x"), SKILL))
    assert error.code == "unsafe_path" and "not a safe path" in error.detail


def test_a_link_is_refused_and_zip_noise_is_skipped() -> None:
    link = zipfile.ZipInfo("skills/diagrams/passwd")
    link.external_attr = 0o120777 << 16
    assert refused(raw_zip((link, "/etc/passwd"), SKILL)).code == "unsafe_path"
    junk = raw_zip(("__MACOSX/._SKILL.md", b"\x00\x01"), (".DS_Store", b"\xff"), SKILL)
    assert list(unpack(junk).files) == [SKILL[0]]


def test_zip_bombs_are_refused(monkeypatch: pytest.MonkeyPatch) -> None:
    bomb = refused(raw_zip(("skills/diagrams/zeros.md", "0" * 900_000), SKILL))
    assert bomb.code == "zip_bomb" and "expands too much" in bomb.detail
    monkeypatch.setattr(bundle_format, "MAX_RATIO", 10**9)
    huge = refused(raw_zip(("skills/diagrams/big.md", "0" * (bundle_format.MAX_ENTRY + 1))))
    assert "over 1024 KB unzipped" in huge.detail
    monkeypatch.setattr(bundle_format, "MAX_TOTAL", 1000)  # the manifest takes about 250
    two = raw_zip(("skills/diagrams/a.md", "a" * 600), ("skills/diagrams/b.md", "b" * 600))
    many = refused(two)
    assert many.code == "zip_bomb" and "expands to over" in many.detail


def test_limits_on_the_file_and_its_entries(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(bundle_format, "MAX_BYTES", 100)
    with pytest.raises(BundleTooLarge) as caught:
        unpack(b"x" * 101)
    assert caught.value.status == 413
    monkeypatch.setattr(bundle_format, "MAX_BYTES", 5_000_000)
    monkeypatch.setattr(bundle_format, "MAX_ENTRIES", 2)
    assert "holds 2" in refused(raw_zip(SKILL, ("skills/diagrams/a.md", "a"))).detail


def test_files_radicle_never_writes_are_refused() -> None:
    encrypted = bytearray(raw_zip(SKILL, meta=None))
    encrypted[encrypted.rindex(b"PK\x01\x02") + 8] |= 0x1  # zipfile never writes the flag
    no_ref = {**META, "contents": [{"kind": "skill"}]}
    cases = {
        b"not a zip at all": "or it is damaged",
        raw_zip(SKILL, SKILL): "is in the file twice",
        raw_zip(("skills/diagrams/a.bin", b"\xff\xfe\x00")): "is not text",
        bytes(encrypted): "encrypted",
        raw_zip(SKILL, meta=None): "no manifest.json",
        raw_zip(SKILL, meta="nope"): "not Radicle's",
        raw_zip(SKILL, meta={**META, "format_version": 0}): "no valid format_version",
        raw_zip(SKILL, meta={**META, "kind": "ticket"}): "does not say what the file carries",
        raw_zip(SKILL, meta=no_ref): "each with a kind and a ref",
    }
    for data, message in cases.items():
        assert message in refused(data).detail, message
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w") as zf:
        zf.writestr(bundle_format.MANIFEST, "{not json")
    assert "not valid JSON" in refused(buf.getvalue()).detail


def test_a_newer_format_asks_to_update() -> None:
    newer = {**META, "format_version": 2, "radicle_version": "0.9.0"}
    error = refused(raw_zip(SKILL, meta=newer))
    assert error.code == "bundle_too_new"
    assert "format v2, from Radicle 0.9.0" in error.detail and "update it" in error.detail
