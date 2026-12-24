"""The notebook over MCP: the person's Claude adds, edits, starts, validates and reopens
entries after asking, and draws where they left off with the UI kit."""

import base64

from tests.conftest import Team
from tests.integration.test_attachments import png
from tests.mcp.conftest import McpFor, error_text, payload

WRITES = (
    "add_notes",
    "update_note",
    "close_note",
    "reopen_note",
    "start_note",
    "delete_note",
    "attach_note_image",
)


async def test_notebook_round_trip(board: Team, mcp_for: McpFor) -> None:
    async with mcp_for(board.member) as mcp:
        tools = {t.name: t for t in (await mcp.list_tools()).tools}
        assert all("after they say yes" in (tools[n].description or "") for n in WRITES)
        summary_meta = tools["get_notebook_summary"].meta or {}
        assert summary_meta["ui"]["resourceUri"] == "ui://radicle/view-blocks"

        notes = [
            {"text": "Ver la charla de MCP Apps", "due_date": "2026-12-24",
             "links": ["https://modelcontextprotocol.io"], "source": "el jueves la charla"},
            {"text": "El tablero se ve cortado en el iPad"},
        ]  # fmt: skip
        talk, ipad = payload(await mcp.call_tool("add_notes", {"notes": notes}))
        assert talk["links"] == ["https://modelcontextprotocol.io"] and not talk["started"]
        page = payload(await mcp.call_tool("list_notes", {}))
        assert [e["id"] for e in page["items"]] == [talk["id"], ipad["id"]]
        assert page["counts"] == {"pending": 2, "closed": 0}

        later = {"note": talk["id"], "changes": {"due_date": "2026-12-28"}}
        assert payload(await mcp.call_tool("update_note", later))["due_date"] == "2026-12-28"
        start = {"note": ipad["id"], "project": "PA", "area": "Frontend", "branch": "fix/ipad"}
        started = payload(await mcp.call_tool("start_note", start))
        assert started["started"] and started["ticket"] == "PA-1 · To Do"
        image = {
            "note": ipad["id"],
            "filename": "captura.png",
            "content_base64": base64.b64encode(png(30, 20)).decode(),
        }
        assert payload(await mcp.call_tool("attach_note_image", image))["images"] == ["captura.png"]

        closed = payload(await mcp.call_tool("close_note", {"note": talk["id"]}))
        assert closed["closed_at"]
        done = payload(await mcp.call_tool("list_notes", {"page": "closed"}))
        assert [e["text"] for e in done["items"]] == ["Ver la charla de MCP Apps"]
        back = payload(await mcp.call_tool("reopen_note", {"note": talk["id"]}))
        assert back["closed_at"] is None

        s = payload(await mcp.call_tool("get_notebook_summary", {"lang": "es"}))
        assert s["title"].startswith("Tu libreta · ") and s["pending"] == 2
        assert s["blocks"][0]["type"] == "note" and s["blocks"][1]["type"] == "tiles"
        assert s["focus"][0]["id"] == ipad["id"]

        gone = payload(await mcp.call_tool("delete_note", {"note": talk["id"]}))
        assert gone == {"deleted": talk["id"]}
        assert payload(await mcp.call_tool("list_notes", {}))["counts"]["pending"] == 1


async def test_notebook_tool_errors(board: Team, mcp_for: McpFor) -> None:
    missing = "00000000-0000-0000-0000-000000000000"
    async with mcp_for(board.member) as mcp:
        [mine] = payload(await mcp.call_tool("add_notes", {"notes": [{"text": "Mío"}]}))
        empty = error_text(await mcp.call_tool("update_note", {"note": mine["id"], "changes": {}}))
        assert "at least one field" in empty
        assert "not in your notebook" in error_text(
            await mcp.call_tool("close_note", {"note": missing})
        )
        bad = {"notes": [{"text": "x", "ticket": "PA-99"}]}
        assert "PA-99 not found" in error_text(await mcp.call_tool("add_notes", bad))
        image = {"note": mine["id"], "filename": "x.png", "content_base64": "%%%"}
        assert "not valid base64" in error_text(await mcp.call_tool("attach_note_image", image))
        start = {"note": mine["id"], "project": "PA"}
        assert "Area is required" in error_text(await mcp.call_tool("start_note", start))
    async with mcp_for(board.viewer) as mcp:
        other = error_text(await mcp.call_tool("delete_note", {"note": mine["id"]}))
        assert "not in your notebook" in other
        assert payload(await mcp.call_tool("list_notes", {}))["items"] == []
