"""On-screen tutorials: steps that point at (or click) known parts of the UI.

Tours only use targets from this catalog. Each target is a `data-tour` value in the web app
and the page it lives on ({project} is filled in by the app). Tours never submit: clicking a
target marked `submit` is turned into pointing at it in the guide's, and refused in the ones
people make (RAD-211).
"""

import difflib
import json
from dataclasses import dataclass
from pathlib import Path
from typing import Any, Literal

from radicle.platform.errors import ValidationFailed

Action = Literal["point", "click"]


@dataclass(frozen=True)
class Target:
    page: str | None  # route, or None when it shows on every page or inside a dialog
    about: str  # what it is, for whoever writes a tour
    submit: bool = False


def _t(page: str | None, about: str, submit: bool = False) -> Target:
    return Target(page, about, submit)


P = "/p/{project}"
TARGETS: dict[str, Target] = {
    "nav.projects": _t("/", "Projects, in the left menu"),
    "nav.approvals": _t("/approvals", "To approve, in the left menu"),
    "nav.notebook": _t("/notebook", "Notebook, in the left menu"),
    "nav.planning": _t("/planning", "Planning, in the left menu"),
    "nav.docs": _t("/folio", "Docs, in the left menu"),
    "nav.agents": _t("/agents", "Agents, in the left menu"),
    "nav.skills": _t("/skills", "Skills, in the left menu"),
    "nav.flows": _t("/flows", "Flows, in the left menu"),
    "nav.ui-kit": _t("/components", "UI components, in the left menu"),
    "nav.my-tickets": _t("/me/tickets", "My tickets, in the left menu"),
    "nav.views": _t("/views", "Views, in the left menu"),
    "nav.dashboards": _t("/dashboards", "Dashboards, in the left menu"),
    "nav.help": _t("/help", "Help, in the left menu"),
    "nav.radi-mcp": _t("/me", "Radi and MCP, in the left menu: the profile and its tokens"),
    "nav.admin": _t("/admin", "Admin, in the left menu (instance admins)"),
    "topbar.search": _t(None, "Search bar at the top: ticket keys or RQL"),
    "topbar.create-ticket": _t(None, "Create ticket button, top right; opens the ticket dialog"),
    "radi": _t(None, "Radi, the green ball at the bottom right"),
    "projects.create": _t("/", "Create project button; opens the project dialog"),
    "project-form.name": _t(None, "Project dialog: name"),
    "project-form.key": _t(None, "Project dialog: key, the ticket prefix like PAY"),
    "project-form.template": _t(None, "Project dialog: template with workflows and fields"),
    "project-form.mode": _t(None, "Project dialog: Linked or Independent template"),
    "project-form.description": _t(None, "Project dialog: description"),
    "project-form.submit": _t(None, "Project dialog: Create button", submit=True),
    "ticket-form.type": _t(None, "Ticket dialog: Task, Bug or Draft"),
    "ticket-form.title": _t(None, "Ticket dialog: title"),
    "ticket-form.area": _t(None, "Ticket dialog: area"),
    "ticket-form.submit": _t(None, "Ticket dialog: Create button", submit=True),
    "project.tab.summary": _t(f"{P}/summary", "Project tab: Summary dashboard"),
    "project.tab.board": _t(f"{P}/board", "Project tab: Board"),
    "project.tab.backlog": _t(f"{P}/backlog", "Project tab: Backlog and sprints"),
    "project.tab.inbox": _t(f"{P}/inbox", "Project tab: Inbox of drafts"),
    "project.tab.list": _t(f"{P}/list", "Project tab: List of tickets"),
    "project.tab.timeline": _t(f"{P}/timeline", "Project tab: Timeline"),
    "project.tab.reports": _t(f"{P}/reports", "Project tab: Reports"),
    "project.tab.settings": _t(f"{P}/settings", "Project tab: Settings"),
    "project.tab.context": _t(f"{P}/context", "Project tab: Context, with its repositories"),
    "project.tab.branches": _t(f"{P}/branches", "Project tab: Branches"),
    "project.tab.github": _t(f"{P}/github", "Project tab: GitHub"),
    "board.swimlanes": _t(f"{P}/board", "Board: swimlanes selector (rows by area...)"),
    "board.quick-filters": _t(f"{P}/board", "Board: quick filters"),
    "board.configure": _t(f"{P}/board", "Board: Configure button (admins)"),
    "board.new": _t(f"{P}/board", "Board: New board button (admins)"),
    "list.rql": _t(f"{P}/list", "List: RQL query box"),
    "list.filter": _t(f"{P}/list", "List: Filter button; opens the filter panel"),
    "list.group-by": _t(f"{P}/list", "List: Group by selector"),
    "list.saved-filters": _t(f"{P}/list", "List: Saved filters dropdown"),
    "approvals.inbox": _t("/approvals", "To approve: what waits and its changes"),
    "notebook.add": _t("/notebook", "Notebook: box to write something pending"),
    "notebook.tab.closed": _t("/notebook", "Notebook: Closed tab"),
    "planning.projects": _t("/planning", "Planning: which projects to see"),
    "planning.tab.table": _t("/planning?tab=table", "Planning: table of projects"),
    "planning.tab.milestones": _t("/planning?tab=milestones", "Planning: Milestones tab"),
    "planning.tab.sprints": _t("/planning?tab=sprints", "Planning: Sprints tab"),
    "planning.tab.canvas": _t("/planning?tab=canvas", "Planning: Canvas tab"),
    "planning.share": _t("/planning", "Planning: Share button"),
    "docs.spaces": _t("/folio", "Docs: the spaces"),
    "docs.recent": _t("/folio", "Docs: what changed last"),
    "agents.team": _t("/agents", "Agents: all of them in a row"),
    "skills.mine": _t("/skills", "Skills: My skills tab"),
    "skills.packs": _t("/skills?tab=packs", "Skills: Packs tab"),
    "flows.ask": _t("/flows", "Flows: box to describe one for your Claude"),
    "flows.new": _t("/flows", "Flows: New flow button"),
    "help.ask": _t("/help", "Help: box to ask your Claude for a tour of something"),
    "views.ask": _t("/views", "Views: box to describe one for your Claude"),
    "views.new": _t("/views", "Views: New view button"),
    "ui-kit.blocks": _t("/components", "UI components: the blocks"),
    "ui-kit.connect": _t("/components", "UI components: how to connect your chat"),
    "tokens.new": _t("/me", "Profile: name and button for a new token"),
    "settings.tab.members": _t(f"{P}/settings?tab=members", "Settings: Members tab"),
    "settings.tab.permissions": _t(f"{P}/settings?tab=permissions", "Settings: Permissions"),
    "settings.tab.levels": _t(f"{P}/settings?tab=levels", "Settings: security Levels"),
    "settings.tab.inbox": _t(f"{P}/settings?tab=inbox", "Settings: Inbox and public form"),
    "settings.tab.workflows": _t(f"{P}/settings?tab=workflows", "Settings: Workflows"),
    "members.picker": _t(f"{P}/settings?tab=members", "Members: search people or groups"),
    "members.role": _t(f"{P}/settings?tab=members", "Members: role for the person to add"),
    "members.add": _t(f"{P}/settings?tab=members", "Members: Add button", submit=True),
    "admin.tab.users": _t("/admin?tab=users", "Admin: People tab"),
    "admin.tab.agents": _t("/admin?tab=agents", "Admin: Agents tab"),
    "admin.tab.groups": _t("/admin?tab=groups", "Admin: Groups tab"),
    "admin.tab.sso": _t("/admin?tab=sso", "Admin: SSO tab"),
    "admin.tab.audit": _t("/admin?tab=audit", "Admin: Audit log tab"),
    "admin.tab.settings": _t("/admin?tab=settings", "Admin: Settings tab"),
    "users.new": _t("/admin?tab=users", "People: New account button; opens the account dialog"),
    "user-form.kind": _t(None, "User dialog: Person or Agent (LLM or worker)"),
    "user-form.name": _t(None, "User dialog: name"),
    "user-form.handle": _t(None, "User dialog: handle"),
    "user-form.mcp": _t(None, "User dialog: MCP tools an agent may use"),
    "user-form.submit": _t(None, "User dialog: Create button", submit=True),
}


# What opens each dialog: a tour has to click it before showing what is inside.
OPENS = {
    "project-form.": "projects.create",
    "ticket-form.": "topbar.create-ticket",
    "user-form.": "users.new",
}
MAX_STEPS = 12
MAX_TEXT = 400


def opener(target: str) -> str | None:
    return next((by for prefix, by in OPENS.items() if target.startswith(prefix)), None)


@dataclass(frozen=True)
class Step:
    target: str
    action: Action
    text: str

    def view(self) -> dict[str, Any]:
        target = TARGETS[self.target]
        return {
            "target": self.target,
            "action": self.action,
            "page": target.page,
            "text": self.text,
        }


def clean(raw: Any) -> list[Step]:
    """Valid steps: only known targets, and submits become pointing."""
    steps: list[Step] = []
    if not isinstance(raw, list):
        return steps
    for item in raw[:MAX_STEPS]:
        if not isinstance(item, dict):
            continue
        target = str(item.get("target", ""))
        text = str(item.get("text", "")).strip()[:MAX_TEXT]
        if target not in TARGETS or not text:
            continue
        action: Action = "click" if item.get("action") == "click" else "point"
        if TARGETS[target].submit:
            action = "point"
        steps.append(Step(target, action, text))
    return steps


def _invalid(number: int, message: str) -> ValidationFailed:
    return ValidationFailed(
        f"Step {number}: {message}",
        code="invalid_tour",
        errors=[{"field": f"steps.{number - 1}", "message": "invalid"}],
    )


def _like(target: str) -> str:
    """Targets with a similar name, or the ones of the same part of the app."""
    near = difflib.get_close_matches(target, TARGETS, n=5, cutoff=0.5)
    part = target.split(".")[0]
    near = near or [t for t in TARGETS if t.split(".")[0] == part][:8]
    return f"Did you mean {', '.join(near)}? " if near else ""


def parse(raw: Any) -> list[Step]:
    """The steps of a tour someone wrote, or what is wrong with the first one that won't play."""
    if not isinstance(raw, list) or not 1 <= len(raw) <= MAX_STEPS:
        raise ValidationFailed(
            f"A tour has between 1 and {MAX_STEPS} steps.",
            code="invalid_tour",
            errors=[{"field": "steps", "message": "invalid"}],
        )
    steps: list[Step] = []
    clicked: set[str] = set()
    for n, item in enumerate(raw, 1):
        if not isinstance(item, dict):
            raise _invalid(n, "it needs a target, an action (point or click) and a text.")
        target, text = str(item.get("target") or ""), str(item.get("text") or "").strip()
        if target not in TARGETS:
            raise _invalid(
                n,
                f"nothing on the screen is called '{target}'. {_like(target)}"
                "GET /api/v1/assistant/tour-targets lists them all.",
            )
        if not 1 <= len(text) <= MAX_TEXT:
            raise _invalid(n, f"say what Radi tells there in 1 to {MAX_TEXT} characters.")
        if (item.get("action") or "point") not in ("point", "click"):
            raise _invalid(n, "the action is point or click.")
        action: Action = "click" if item.get("action") == "click" else "point"
        if action == "click" and TARGETS[target].submit:
            raise _invalid(n, f"a tour never presses {target}: the person does. Use point.")
        if (needs := opener(target)) and needs not in clicked:
            raise _invalid(n, f"{target} is in a dialog. Add a step before that clicks {needs}.")
        if action == "click":
            clicked.add(target)
        steps.append(Step(target, action, text))
    return steps


# Each guide section's tour, by section key.
GUIDE_TOURS: dict[str, list[dict[str, str]]] = json.loads(
    (Path(__file__).parent / "guide" / "tours.json").read_text(encoding="utf-8")
)


def guide_tour(key: str | None, lang: str) -> list[Step]:
    return clean(
        [
            {"target": r["target"], "action": r["action"], "text": r.get(lang) or r["en"]}
            for r in GUIDE_TOURS.get(key or "", [])
        ]
    )
