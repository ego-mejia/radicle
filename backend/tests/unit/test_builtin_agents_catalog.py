"""ADR 0056: the agents that come with Radicle are folders, checked when they load."""

import json
import shutil
from pathlib import Path

import pytest

from radicle.docket.core import mcp_catalog
from radicle.docket.services import builtin_agents
from radicle.docket.services.builtin_agents import CatalogError, load_catalog
from radicle.folio.mcp import catalog as folio_catalog
from radicle.platform import mcp_tools

EXAMPLE = Path(__file__).resolve().parents[1] / "fixtures" / "builtin_agents"


@pytest.fixture(autouse=True)
def _registered_tools() -> None:
    """The app registers both catalogs at startup; registering again changes nothing."""
    mcp_tools.register(mcp_catalog.CATALOG)
    mcp_tools.register(folio_catalog.CATALOG)


@pytest.fixture
def catalog(tmp_path: Path) -> Path:
    shutil.copytree(EXAMPLE, tmp_path / "agents")
    return tmp_path / "agents"


def _edit(catalog: Path, **agent: object) -> None:
    path = catalog / "example" / "agent.json"
    data = json.loads(path.read_text())
    data["agent"].update(agent)
    path.write_text(json.dumps(data))


def test_the_shipped_catalog_is_valid() -> None:
    """Every folder in builtin_agents/ loads; a later agent is checked here first."""
    shipped = load_catalog()
    assert len({d.handle for d in shipped}) == len(shipped)
    for agent in shipped:
        assert agent.prompt and agent.mcp_tools


def test_an_example_folder_loads_like_an_exported_agent(catalog: Path) -> None:
    (catalog / "example" / "skills" / "plain-notes" / ".DS_Store").write_text("junk")
    [agent] = load_catalog(catalog)
    assert (agent.key, agent.handle, agent.display_name) == ("example", "example", "Example")
    assert (agent.department, agent.color, agent.sprout) == ("Samples", "#C6F432", "magnifier")
    # In catalog order, whatever order the file lists them.
    assert agent.mcp_tools == ("whoami", "get_ticket", "add_comment", "propose_prompt_version")
    assert agent.prompt.startswith("You are Example."), "the export's front matter is dropped"
    [skill] = agent.skills
    assert [f["path"] for f in skill.files] == ["SKILL.md", "references/example.md"]
    assert skill.description == "Short, direct comments." and skill.when_to_use == ""
    assert [(t.trigger, t.enabled) for t in agent.tasks] == [
        ("Every Monday, 9:00", True),
        ("When a ticket closes", False),
    ]
    assert agent.eval_cases[0].expected == "Says PA-2 blocks it"


def test_no_folder_means_no_builtin_agents(tmp_path: Path) -> None:
    assert load_catalog(tmp_path / "missing") == []


def test_built_in_agents_only_read_comment_and_propose() -> None:
    allowed = builtin_agents.allowed_tools()
    assert {"get_ticket", "search_docs", "add_comment", "propose_prompt_version"} <= allowed
    assert {"submit_for_publication", "update_skill_file", "run_prompt_eval"} <= allowed
    for writes in ("create_ticket", "transition_ticket", "approve_prompt_version", "next_ticket"):
        assert writes not in allowed
    assert builtin_agents.not_allowed(["get_ticket", "update_ticket"]) == ["update_ticket"]
    assert builtin_agents.not_allowed(None) == ["every tool"]


@pytest.mark.parametrize(
    ("change", "reason"),
    [
        ({"mcp_tools": ["get_ticket", "create_ticket"]}, "remove create_ticket"),
        ({"mcp_tools": None}, "must list the MCP tools"),
        ({"handle": "Example"}, "must be lowercase"),
        ({"handle": "x"}, "Invalid handle"),
        ({"color": "lime"}, "is not a color"),
        ({"color": 7}, "a string or null"),
        ({"sprout": "rose"}, "is not a sprout"),
        ({"display_name": ""}, "'display_name' must be a non-empty string"),
        ({"role": "r" * 81}, "too long"),
    ],
)
def test_a_wrong_field_says_which_agent_and_what(
    catalog: Path, change: dict[str, object], reason: str
) -> None:
    _edit(catalog, **change)
    with pytest.raises(CatalogError, match="Built-in agent 'example'") as err:
        load_catalog(catalog)
    assert reason in str(err.value)


def test_a_broken_folder_says_what_to_fix(catalog: Path) -> None:
    folder = catalog / "example"
    (folder / "prompt" / "PROMPT.md").write_text("---\nversion: 1\n---\n\n  ")
    with pytest.raises(CatalogError, match=r"PROMPT\.md must have 1 to"):
        load_catalog(catalog)
    (folder / "prompt" / "PROMPT.md").unlink()
    with pytest.raises(CatalogError, match=r"PROMPT\.md is missing"):
        load_catalog(catalog)
    (folder / "prompt" / "PROMPT.md").write_text("Hi")
    (folder / "skills" / "plain-notes" / "SKILL.md").unlink()
    with pytest.raises(CatalogError, match=r"needs a SKILL\.md"):
        load_catalog(catalog)
    shutil.rmtree(folder / "skills")
    with pytest.raises(CatalogError, match="no folder skills/plain-notes/"):
        load_catalog(catalog)
    (folder / "agent.json").write_text("{not json")
    with pytest.raises(CatalogError, match="not JSON"):
        load_catalog(catalog)
    (folder / "agent.json").write_text(json.dumps({"format": "other", "agent": {}}))
    with pytest.raises(CatalogError, match="format 'radicle-agent'"):
        load_catalog(catalog)


def test_folder_names_and_handles_are_unique(catalog: Path) -> None:
    shutil.copytree(catalog / "example", catalog / "twin")
    with pytest.raises(CatalogError, match="share the handle example"):
        load_catalog(catalog)
    shutil.rmtree(catalog / "twin")
    shutil.copytree(catalog / "example", catalog / "Bad_Name")
    with pytest.raises(CatalogError, match="name the folder like rayo"):
        load_catalog(catalog)


def test_tasks_and_cases_are_checked(catalog: Path) -> None:
    path = catalog / "example" / "agent.json"
    data = json.loads(path.read_text())
    data["tasks"] = [{"trigger": "t" * 201, "action": "a"}]
    path.write_text(json.dumps(data))
    with pytest.raises(CatalogError, match="at most 200 characters"):
        load_catalog(catalog)
    data["tasks"], data["eval_cases"] = "every day", []
    path.write_text(json.dumps(data))
    with pytest.raises(CatalogError, match="'tasks' must be a list of objects"):
        load_catalog(catalog)
    data["tasks"], data["eval_cases"] = [], [{"name": "No input"}]
    path.write_text(json.dumps(data))
    with pytest.raises(CatalogError, match="'input' must be a non-empty string"):
        load_catalog(catalog)


def test_an_agent_can_share_the_skill_of_another(catalog: Path) -> None:
    twin = catalog / "twin"
    shutil.copytree(catalog / "example", twin)
    shutil.rmtree(twin / "skills")
    data = json.loads((twin / "agent.json").read_text())
    data["agent"]["handle"] = "twin"
    data["skills"][0]["from"] = "example"
    (twin / "agent.json").write_text(json.dumps(data))
    example, shares = load_catalog(catalog)
    assert shares.skills[0].files == example.skills[0].files
    data["skills"][0]["from"] = "../example"
    (twin / "agent.json").write_text(json.dumps(data))
    with pytest.raises(CatalogError, match="name of an agent's folder"):
        load_catalog(catalog)
    for shipped in load_catalog():
        for skill in shipped.skills:
            assert skill.files[0]["path"] == "SKILL.md", (shipped.key, skill.slug)
            assert skill.kind, (shipped.key, skill.slug)
    data["skills"][0] |= {"from": "example", "kind": "magic"}
    (twin / "agent.json").write_text(json.dumps(data))
    with pytest.raises(CatalogError, match="'kind' is one of code, write"):
        load_catalog(catalog)
