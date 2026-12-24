"""A fake Unsplash API (RAD-186): no test reaches the network."""

import httpx
import pytest

from radicle.platform.services import safe_fetch

KEY = "unsplash-access-key"


def photo(pid: str) -> dict:
    return {
        "id": pid,
        "alt_description": "Montañas al amanecer",
        "color": "#26402A",
        "urls": {"raw": f"https://images.unsplash.com/photo-{pid}?ixid=abc&ixlib=rb-4.1.0"},
        "links": {"download_location": f"https://api.unsplash.com/photos/{pid}/download?ixid=abc"},
        "user": {"name": "Mónica Ruiz", "username": "monica"},
    }


def fake_unsplash(monkeypatch: pytest.MonkeyPatch) -> list[httpx.Request]:
    """Answers search, photo aa1 and its download with KEY; 401 with another key, 404 for
    any other photo. Returns the requests it got."""
    seen: list[httpx.Request] = []

    async def resolve(host: str) -> list[str]:
        return ["151.101.1.181"]

    def handler(request: httpx.Request) -> httpx.Response:
        seen.append(request)
        if request.headers.get("authorization") != f"Client-ID {KEY}":
            return httpx.Response(401, json={"errors": ["OAuth error: invalid token"]})
        path = request.url.path
        if path == "/search/photos":
            return httpx.Response(200, json={"results": [photo("aa1"), photo("bb2"), "junk"]})
        if path == "/photos/aa1":
            return httpx.Response(200, json=photo("aa1"))
        if path == "/photos/aa1/download":
            return httpx.Response(200, json={"url": "https://images.unsplash.com/x"})
        return httpx.Response(404, json={"errors": ["Couldn't find Photo"]})

    monkeypatch.setattr(safe_fetch, "resolve", resolve)
    monkeypatch.setattr(safe_fetch, "transport", httpx.MockTransport(handler))
    return seen
