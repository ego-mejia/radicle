"""The app's index for a public link: the right status and headers, so a revoked link is a
real 404 and `noindex` reaches crawlers that never run JavaScript."""

from pathlib import Path

from fastapi.responses import HTMLResponse

from radicle.platform.config import get_settings

FALLBACK = "<!doctype html><title>Radicle</title><div id=root></div>"


def page(*, found: bool, noindex: bool = True) -> HTMLResponse:
    static = get_settings().static_dir
    index = Path(static, "index.html") if static else None
    html = index.read_text() if index and index.is_file() else FALLBACK
    headers = {"Cache-Control": "no-store", "Referrer-Policy": "no-referrer"}
    if noindex or not found:
        headers["X-Robots-Tag"] = "noindex, nofollow"
    return HTMLResponse(html, status_code=200 if found else 404, headers=headers)
