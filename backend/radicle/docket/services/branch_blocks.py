"""The branches of a project as blocks of the UI kit (RAD-171): the same view in the chat, for
list_branches, in a saved view and in the app's tab."""

from collections.abc import Sequence
from typing import Any, Literal

from radicle.docket.db.models import BranchState
from radicle.docket.services import github_api, github_sync
from radicle.docket.services.branch_tree import Group, Part, RepoTree, Row
from radicle.platform.services import view_blocks

Lang = Literal["en", "es"]
Block = dict[str, Any]
# What a block of the kit takes.
MAX_BASES, MAX_ROWS, MAX_PARTS, MAX_TEXT = 12, 60, 40, 200


def _part(p: Part, full_name: str | None) -> Block:
    row = p.row
    on_github = bool(row and row.on_github)
    url = f"https://{github_api.host()}/{full_name}/tree/{p.name}" if on_github else None
    return {
        "branch": p.name[:MAX_TEXT],
        "base": p.base[:MAX_TEXT],
        "title": p.title[:MAX_TEXT],
        "state": p.state.value,
        "stage": p.stage.value if p.stage else None,
        "active": p.active,
        "pull": p.pull.number if p.pull else None,
        "ahead": row.ahead if row and p.state is not BranchState.merged else None,
        "behind": row.behind if row and p.state is not BranchState.merged else None,
        "checks": row.checks if row and p.pull else None,
        "url": p.pull.url if p.pull else url,
    }


def _row(r: Row, full_name: str | None) -> Block:
    kept = [p.row for p in r.parts if p.row]
    return {
        "key": r.known.key if r.known else None,
        "title": (r.known.ticket.title if r.known else r.parts[0].title)[:MAX_TEXT],
        "state": r.state.value,
        "stage": r.stage.value if r.stage else None,
        "added": sum(x.added or 0 for x in kept),
        "removed": sum(x.removed or 0 for x in kept),
        "parts": [_part(p, full_name) for p in r.parts[-MAX_PARTS:]],
    }


def _detail(g: Group, es: bool) -> str | None:
    wave = f"{g.milestone} · {'Ola' if es else 'Wave'} {g.wave}" if g.milestone else None
    pull = f"PR #{g.pull.number}" if g.pull else None
    return " · ".join(x for x in (wave, pull) if x) or None


def branches(tree: RepoTree, lang: Lang = "en") -> Block | None:
    """None when the repo has nothing to show."""
    if not tree.groups:
        return None
    bases = [
        {
            "branch": g.base,
            "detail": _detail(g, lang == "es"),
            "merged": g.merged,
            "done": g.done,
            "total": g.total,
            "rows": [_row(r, tree.full_name) for r in g.rows[:MAX_ROWS]],
            "waiting": [k.key for k in g.waiting[:MAX_ROWS]],
        }
        for g in tree.groups[:MAX_BASES]
    ]
    return view_blocks.validate({"type": "branches", "trunk": tree.trunk, "bases": bases})


def nothing(lang: Lang) -> Block:
    text = (
        "Sin ramas todavía. Conecta el repo en la pestaña GitHub, o pide a tu Claude que diga "
        "cómo va la suya con report_branches."
        if lang == "es"
        else "No branches yet. Connect the repo in the GitHub tab, or ask your Claude to tell "
        "how its own goes with report_branches."
    )
    return view_blocks.validate({"type": "note", "text": text})


def _tiles(trees: Sequence[RepoTree], es: bool) -> Block | None:
    going = [g for t in trees for g in t.groups if not g.merged]
    rows = [r for g in going for r in g.rows]
    if not rows:
        return None
    parts = [p for r in rows for p in r.parts]
    opened = sum(p.pull is not None and p.pull.closed_at is None for p in parts)
    # The main branch never finishes: it only counts when nothing else gathers work.
    counted = [g for g in going if not g.trunk] or going
    done, total = sum(g.done for g in counted), sum(g.total for g in counted)
    items = [
        ("Merged", "Integrados", f"{done} de {total}" if es else f"{done} of {total}"),
        ("Open pull requests", "PRs abiertos", opened),
        ("Ready to merge", "Listas para unir", sum(p.stage == "ready" for p in parts)),
        ("Moving now", "En curso ahora", sum(r.active for r in rows)),
    ]
    tiles = [{"label": x[es], "value": x[2]} for x in items]
    return view_blocks.validate({"type": "tiles", "items": tiles})


def blocks(trees: Sequence[RepoTree], lang: Lang = "en") -> list[Block]:
    """Figures on top, and the branches of each repo."""
    es = lang == "es"
    out: list[Block] = []
    if (tiles := _tiles(trees, es)) is not None:
        out.append(tiles)
    for t in trees:
        if (block := branches(t, lang)) is not None:
            out.append(block | ({"title": t.repo.name} if len(trees) > 1 else {}))
        if t.connection is not None and t.connection.problem:
            text = f"{t.repo.name}: {github_sync.PROBLEMS[t.connection.problem]}"
            out.append(view_blocks.validate({"type": "note", "tone": "warn", "text": text}))
    return out or [nothing(lang)]
