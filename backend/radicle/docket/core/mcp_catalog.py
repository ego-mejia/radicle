"""The MCP tools by group, and which ones only read. Agents can be limited to a subset."""

from radicle.platform.mcp_tools import Tool

GROUPS: dict[str, tuple[str, ...]] = {
    "context": ("whoami", "list_projects", "get_project", "get_ticket_schema"),
    "find_work": (
        "search_tickets",
        "my_tickets",
        "next_ticket",
        "list_filters",
        "run_filter",
        "save_filter",
    ),
    "tickets": (
        "get_ticket",
        "create_ticket",
        "update_ticket",
        "get_transitions",
        "transition_ticket",
        "change_ticket_type",
        "set_checklist_item",
        "clone_ticket",
        "move_ticket",
        "bulk_update",
        "rank_ticket",
        "get_history",
    ),
    "collaboration": (
        "add_comment",
        "list_comments",
        "link_tickets",
        "unlink_tickets",
        "add_collaborator",
        "remove_collaborator",
    ),
    "files_and_time": (
        "upload_attachment",
        "list_attachments",
        "read_attachment",
        "log_work",
        "list_worklogs",
    ),
    "planning": (
        "create_area",
        "update_area",
        "create_milestone",
        "update_milestone",
        "list_boards",
        "get_board",
        "list_sprints",
        "get_sprint",
        "add_to_sprint",
        "remove_from_sprint",
        "start_sprint",
        "complete_sprint",
        "get_milestone_progress",
        "get_report",
    ),
    "inbox": (
        "list_inbox",
        "score_inbox_item",
        "approve_inbox_item",
        "discard_inbox_item",
        "mark_inbox_duplicate",
    ),
    "agents": (
        "list_approvals",
        "get_prompt",
        "propose_prompt_version",
        "approve_prompt_version",
        "add_eval_case",
        "run_prompt_eval",
        "update_agent_profile",
        "list_agent_tasks",
        "export_agent",
    ),
    "skills": (
        "list_skills",
        "get_skill",
        "create_skill",
        "update_skill_file",
        "submit_skill_version",
        "run_skill_test",
        "approve_skill_version",
        "assign_skill",
    ),
}

TOOLS: tuple[str, ...] = tuple(name for names in GROUPS.values() for name in names)
GROUP_OF: dict[str, str] = {name: group for group, names in GROUPS.items() for name in names}

# Tools that never change anything (next_ticket can claim, so it is not here).
READ_ONLY: frozenset[str] = frozenset(
    {
        "whoami",
        "list_projects",
        "get_project",
        "get_ticket_schema",
        "search_tickets",
        "my_tickets",
        "list_filters",
        "run_filter",
        "get_ticket",
        "get_transitions",
        "get_history",
        "list_comments",
        "list_attachments",
        "read_attachment",
        "list_worklogs",
        "list_boards",
        "get_board",
        "list_sprints",
        "get_sprint",
        "get_milestone_progress",
        "get_report",
        "list_inbox",
        "list_approvals",
        "get_prompt",
        "list_agent_tasks",
        "export_agent",
        "list_skills",
        "get_skill",
    }
)

CATALOG: tuple[Tool, ...] = tuple(Tool(n, GROUP_OF[n], n in READ_ONLY) for n in TOOLS)
