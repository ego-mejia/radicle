"""Views in the chat as MCP Apps (RAD-177): the page a host such as Orca or Claude Desktop
draws inline for a tool. The frontend build writes each one, scripts inlined, to
<static_dir>/mcp-apps/<name>.html."""

from pathlib import Path

from radicle.platform.config import get_settings

MIME = "text/html;profile=mcp-app"

_NOT_BUILT = """<!doctype html>
<html><body style="font: 14px system-ui; margin: 12px">
<p>This view comes with Radicle's built frontend. Build it with <code>pnpm build</code> in
<code>frontend/</code> and point <code>RADICLE_STATIC_DIR</code> at <code>frontend/dist</code>.</p>
</body></html>
"""


def page(name: str) -> str:
    """The view's HTML, or a page that says how to build it when the frontend is not built."""
    static = get_settings().static_dir
    if static:
        path = Path(static, "mcp-apps", f"{name}.html")
        if path.is_file():
            return path.read_text(encoding="utf-8")
    return _NOT_BUILT
