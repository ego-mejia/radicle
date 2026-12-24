import httpx
import pytest

from radicle.docket.services import pack_source
from radicle.docket.services.pack_source import SourceUnavailable
from tests.fake_github import FIRST, FakeGitHub, sha


@pytest.fixture
def github(monkeypatch: pytest.MonkeyPatch) -> FakeGitHub:
    return FakeGitHub().install(monkeypatch)


async def test_reads_a_commit_without_links(github: FakeGitHub) -> None:
    assert await pack_source.latest("monica/tools") == FIRST
    tree = await pack_source.tree("monica/tools", FIRST)
    assert "skills/tdd/SKILL.md" in tree and "skills/tdd/link.md" not in tree
    texts = await pack_source.download("monica/tools", FIRST, tree)
    assert texts["skills/tdd/references/red.md"] == "Red first."


async def test_leaves_out_what_is_not_text(github: FakeGitHub) -> None:
    github.commits[FIRST]["font"] = b"\x00\x01"
    github.commits[FIRST]["latin"] = b"\xff\xfe"
    files = {"font": sha(b"\x00\x01"), "latin": sha(b"\xff\xfe"), "README.md": sha("# Tools")}
    assert await pack_source.download("monica/tools", FIRST, files) == {"README.md": "# Tools"}


async def test_refuses_what_is_not_what_was_reviewed(
    github: FakeGitHub, monkeypatch: pytest.MonkeyPatch
) -> None:
    with pytest.raises(SourceUnavailable, match="different from the reviewed"):
        await pack_source.download("monica/tools", FIRST, {"README.md": "0" * 40})
    with pytest.raises(SourceUnavailable, match="not at a branch"):
        await pack_source.download("monica/tools", "main", {})
    monkeypatch.setattr(pack_source, "MAX_TOTAL", 3)
    with pytest.raises(SourceUnavailable, match="larger"):
        await pack_source.download("monica/tools", FIRST, {"README.md": sha("# Tools")})


@pytest.mark.parametrize(
    ("answer", "message"),
    [
        (httpx.Response(403), "limiting"),
        (httpx.Response(404), "any more"),
        (httpx.Response(302, headers={"location": "https://example.com"}), "any more"),
        (httpx.Response(200, text="<html>"), "not a commit"),
    ],
)
async def test_says_what_github_answered(
    monkeypatch: pytest.MonkeyPatch, answer: httpx.Response, message: str
) -> None:
    monkeypatch.setattr(pack_source, "transport", httpx.MockTransport(lambda _: answer))
    with pytest.raises(SourceUnavailable, match=message):
        await pack_source.latest("monica/tools")


async def test_says_when_it_is_offline_or_too_large(
    github: FakeGitHub, monkeypatch: pytest.MonkeyPatch
) -> None:
    github.down = True
    with pytest.raises(SourceUnavailable, match="connection"):
        await pack_source.latest("monica/tools")
    cut = httpx.MockTransport(lambda _: httpx.Response(200, json={"truncated": True, "tree": []}))
    monkeypatch.setattr(pack_source, "transport", cut)
    with pytest.raises(SourceUnavailable, match="too large"):
        await pack_source.tree("monica/tools", FIRST)
