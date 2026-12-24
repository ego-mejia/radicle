"""Asking GitHub about one repo (RAD-198, ADR 0067)."""

import httpx
import pytest

from radicle.docket.services import github_api
from radicle.platform.config import get_settings
from tests.fake_github_api import TOKEN, FakeGitHubAPI


def test_only_github_addresses_have_an_owner_and_a_repo(monkeypatch: pytest.MonkeyPatch) -> None:
    for url in (
        "https://github.com/monica/shop",
        "https://github.com/monica/shop.git",
        "https://GitHub.com/monica/shop/",
        "git@github.com:monica/shop.git",
        "ssh://git@github.com/monica/shop.git",
    ):
        assert github_api.full_name(url) == "monica/shop", url
    for url in (
        "https://gitlab.com/monica/shop",
        "https://github.com.evil.test/monica/shop",
        "https://evil.test/github.com/monica/shop",
        "https://github.com/monica",
        "https://github.com/monica/shop/issues",
        "https://github.com/monica/../user",
    ):
        assert github_api.full_name(url) is None, url
    monkeypatch.setattr(get_settings(), "github_api_url", "https://git.example.com/api/v3")
    assert github_api.full_name("https://git.example.com/monica/shop") == "monica/shop"
    assert github_api.full_name("https://github.com/monica/shop") is None


async def test_brings_every_open_issue_and_the_last_closed_ones(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setattr(github_api, "PER_PAGE", 2)
    gh = FakeGitHubAPI().install(monkeypatch)
    numbers = [gh.issue(f"Issue {n}") for n in range(8)]
    for number in numbers[:3]:
        gh.close(number)
    async with github_api.github(TOKEN, "monica/shop") as client:
        found = [i["number"] for i in await client.open_issues()]
    assert sorted(found) == [2, 3, 4, 5, 6, 7, 8]


async def test_never_follows_github_to_another_address(monkeypatch: pytest.MonkeyPatch) -> None:
    gh = FakeGitHubAPI().install(monkeypatch)
    gh.fails = httpx.Response(301, headers={"location": "https://evil.test/repos/monica/shop"})
    async with github_api.github(TOKEN, "monica/shop") as client:
        with pytest.raises(github_api.GitHubProblem) as caught:
            await client.repo()
    assert caught.value.code == "github_moved" and len(gh.asked) == 1
