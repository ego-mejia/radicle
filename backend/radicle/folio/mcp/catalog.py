"""Folio's MCP tools by group, for limiting agents (Admin → Users → MCP permissions)."""

from radicle.platform.mcp_tools import Tool

READ = (
    "list_spaces",
    "get_space_tree",
    "search_docs",
    "query_docs",
    "get_page",
    "get_metadata_schema",
    "get_versions",
    "list_templates",
    "list_comments",
    "list_my_tasks",
    "get_feed",
    "list_notifications",
    "query_database",
    "validate_visual",
    "search_visuals",
    "get_visual",
    "get_docs_for_ticket",
    "get_build_spec_items",
    "get_page_analytics",
    "get_search_gaps",
    "list_calendar_events",
    "export_page",
    "list_covers",
    "get_ui_catalog",
    "get_ui_element",
    "list_rules",
    "scan_space",
)

WRITE = (
    "create_page",
    "update_draft",
    "submit_for_publication",
    "list_my_submissions",
    "create_from_template",
    "add_comment",
    "resolve_comment",
    "set_task_done",
    "watch",
    "create_live_doc",
    "append_to_live_doc",
    "add_database_rows",
    "insert_visual",
    "insert_diagram",
    "insert_chart",
    "insert_timeline",
    "save_visual",
    "link_ticket",
    "unlink_ticket",
    "create_tickets_from_build_spec",
    "add_calendar_event",
    "suggest_glossary_terms",
    "set_cover",
    "save_ui_element",
    "save_rule",
    "propose_cleanup",
    "save_report",
)

# Also on /mcp, where most chats connect: main.py puts them there (RAD-204, RAD-195, RAD-192).
ON_BOTH = (
    "search_visuals",
    "get_visual",
    "save_visual",
    "scan_space",
    "get_page",
    "propose_cleanup",
    "save_report",
)

CATALOG: tuple[Tool, ...] = (
    Tool("whoami", "context", read_only=True),
    *(Tool(name, "folio_read", read_only=True) for name in READ),
    *(Tool(name, "folio_write", read_only=name == "list_my_submissions") for name in WRITE),
)
