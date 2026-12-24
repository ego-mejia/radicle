"""Agent, prompt and skill tools: one success and an actionable error each."""

from httpx import AsyncClient

from tests.conftest import (
    Actor,
    Team,
    bearer_for_new_human,
    new_agent,
    new_ticket,
    patch_ticket,
)
from tests.mcp.conftest import McpFor, error_text, payload

SKILL_MD = "---\nname: import-jira\ndescription: Reads a Jira CSV.\n---\n\n# Import\n1. Read it."


async def approver(client: AsyncClient, admin: Actor) -> Actor:
    """A person who is an instance admin, with a token: the only kind who decides."""
    mona = await bearer_for_new_human(client, admin, "monica")
    r = await client.patch(
        "/api/v1/users/monica", headers=admin.headers, json={"is_instance_admin": True}
    )
    assert r.status_code == 200, r.text
    return mona


async def test_prompt_tools(client: AsyncClient, admin: Actor, mcp_for: McpFor) -> None:
    bolt = await new_agent(client, admin, "bolt")
    mona = await approver(client, admin)
    async with mcp_for(bolt) as mcp:
        assert payload(await mcp.call_tool("get_prompt", {"agent": "bolt"}))["in_use"] is None
        v = payload(
            await mcp.call_tool(
                "propose_prompt_version",
                {"agent": "bolt", "body": "# Bolt\nRun the tests.", "note": "Tests first"},
            )
        )
        assert (v["number"], v["status"], v["proposed_by"]) == (1, "proposed", "bolt")
        waiting = payload(await mcp.call_tool("list_approvals"))
        assert waiting[0]["kind"] == "prompt" and waiting[0]["agent"] == "bolt"
        # An agent never decides, not even on its own prompt.
        result = await mcp.call_tool("approve_prompt_version", {"agent": "bolt", "number": 1})
        assert "person" in error_text(result).lower()
    async with mcp_for(mona) as mcp:
        v = payload(await mcp.call_tool("approve_prompt_version", {"agent": "bolt", "number": 1}))
        assert v["status"] == "approved"
        prompt = payload(await mcp.call_tool("get_prompt", {"agent": "bolt"}))
        assert prompt["in_use"]["body"] == "# Bolt\nRun the tests."
        result = await mcp.call_tool("get_prompt", {"agent": "nobody"})
        assert "nobody" in error_text(result)


async def test_prompt_eval_tools(client: AsyncClient, admin: Actor, mcp_for: McpFor) -> None:
    bolt = await new_agent(client, admin, "bolt")
    async with mcp_for(bolt) as mcp:
        args = {"agent": "bolt", "body": "Be brief.", "note": "First"}
        payload(await mcp.call_tool("propose_prompt_version", args))
        case = {"agent": "bolt", "name": "Tests fail", "input": "PA-4: tests fail"}
        made = payload(await mcp.call_tool("add_eval_case", case))
        assert made["name"] == "Tests fail"
        blank = {**case, "name": " "}
        assert "name" in error_text(await mcp.call_tool("add_eval_case", blank))

        todo = payload(await mcp.call_tool("run_prompt_eval", {"agent": "bolt", "number": 1}))
        assert todo["prompt"] == "Be brief." and todo["cases"][0]["id"] == made["id"]
        done = {"agent": "bolt", "number": 1, "results": [{"case_id": made["id"], "passed": True}]}
        assert payload(await mcp.call_tool("run_prompt_eval", done)) == {
            "version": 1,
            "passed": 1,
            "total": 1,
        }
        missing = {"agent": "bolt", "number": 7}
        assert "v7" in error_text(await mcp.call_tool("run_prompt_eval", missing))


async def test_agent_tasks_tool(client: AsyncClient, admin: Actor, mcp_for: McpFor) -> None:
    bolt = await new_agent(client, admin, "bolt")
    r = await client.post(
        "/api/v1/agents/bolt/tasks",
        headers=admin.headers,
        json={"trigger": "Every morning", "action": "Check main"},
    )
    assert r.status_code == 201, r.text
    async with mcp_for(bolt) as mcp:
        tasks = payload(await mcp.call_tool("list_agent_tasks", {"agent": "bolt"}))
        assert [(t["trigger"], t["enabled"]) for t in tasks] == [("Every morning", True)]
        assert error_text(await mcp.call_tool("list_agent_tasks", {"agent": "ghost"}))


async def test_agent_profile_tool(client: AsyncClient, admin: Actor, mcp_for: McpFor) -> None:
    bolt = await new_agent(client, admin, "bolt")
    mona = await approver(client, admin)
    async with mcp_for(mona) as mcp:
        args = {"agent": "bolt", "role": "Backend", "sprout": "pixels"}
        a = payload(await mcp.call_tool("update_agent_profile", args))
        assert (a["role"], a["sprout"]) == ("Backend", "pixels")
        assert "at least one" in error_text(
            await mcp.call_tool("update_agent_profile", {"agent": "bolt"})
        )
    async with mcp_for(bolt) as mcp:
        result = await mcp.call_tool("update_agent_profile", {"agent": "bolt", "sprout": "fan"})
        assert "admin" in error_text(result).lower()


async def test_skill_tools(client: AsyncClient, admin: Actor, mcp_for: McpFor) -> None:
    bolt = await new_agent(client, admin, "bolt")
    mona = await approver(client, admin)
    async with mcp_for(bolt) as mcp:
        args = {"slug": "import-jira", "name": "Import Jira", "skill_md": SKILL_MD}
        made = payload(await mcp.call_tool("create_skill", args))
        assert made["latest"] == {"number": 1, "status": "draft"}
        assert "already" in error_text(await mcp.call_tool("create_skill", args)).lower()

        edit = {"slug": "import-jira", "path": "tests/cases.json", "content": "[1, 2]"}
        out = payload(await mcp.call_tool("update_skill_file", edit))
        assert out["number"] == 1 and out["files"] == ["SKILL.md", "tests/cases.json"]
        bad = {**edit, "path": "SKILL.md", "delete": True}
        assert "SKILL.md" in error_text(await mcp.call_tool("update_skill_file", bad))

        cases = payload(await mcp.call_tool("run_skill_test", {"slug": "import-jira"}))
        assert {f["path"] for f in cases["files"]} == {"SKILL.md", "tests/cases.json"}
        ran = {"slug": "import-jira", "passed": 2, "total": 2, "log": "ok\nok"}
        assert payload(await mcp.call_tool("run_skill_test", ran))["tests"] == "2/2"

        sent = {"slug": "import-jira", "number": 1}
        assert payload(await mcp.call_tool("submit_skill_version", sent))["status"] == "in_review"
        assert "draft" in error_text(await mcp.call_tool("submit_skill_version", sent))
        assert payload(await mcp.call_tool("list_approvals"))[0]["tests"] == "2/2"
        assert error_text(await mcp.call_tool("approve_skill_version", sent))
        assert error_text(
            await mcp.call_tool("assign_skill", {"slug": "import-jira", "agent": "bolt"})
        )
    async with mcp_for(mona) as mcp:
        sent = {"slug": "import-jira", "number": 1}
        assert payload(await mcp.call_tool("approve_skill_version", sent))["status"] == "approved"
        out = payload(await mcp.call_tool("assign_skill", {"slug": "import-jira", "agent": "bolt"}))
        assert out["agents"] == ["bolt"]
        skills = payload(await mcp.call_tool("list_skills"))
        assert skills[0]["approved_version"] == 1 and skills[0]["agents"] == ["bolt"]
        skill = payload(await mcp.call_tool("get_skill", {"slug": "import-jira"}))
        assert skill["version"] == 1 and len(skill["files"]) == 2
        # A newer version nobody approved is not the one agents load, unless they ask for it.
        payload(await mcp.call_tool("update_skill_file", edit | {"content": "[3]"}))
        skill = payload(await mcp.call_tool("get_skill", {"slug": "import-jira"}))
        assert skill["version"] == 1 and skill["latest"]["number"] == 2
        newest = payload(await mcp.call_tool("get_skill", {"slug": "import-jira", "version": 2}))
        assert [f["content"] for f in newest["files"] if f["path"] == edit["path"]] == ["[3]"]
        assert "no skill" in error_text(await mcp.call_tool("get_skill", {"slug": "x"})).lower()


async def test_export_agent_tool(client: AsyncClient, admin: Actor, mcp_for: McpFor) -> None:
    bolt = await new_agent(client, admin, "bolt")
    async with mcp_for(bolt) as mcp:
        args = {"agent": "bolt", "body": "Be brief.", "note": "First"}
        payload(await mcp.call_tool("propose_prompt_version", args))
        folder = payload(await mcp.call_tool("export_agent", {"agent": "bolt"}))
        assert folder["root"] == "bolt" and folder["next"].startswith("Write each file under bolt/")
        files = {f["path"]: f["content"] for f in folder["files"]}
        assert "prompt/versions/v01.md" in files and "agent.json" in files
        assert "ghost" in error_text(await mcp.call_tool("export_agent", {"agent": "ghost"}))

    # An agent limited to other tools cannot export.
    r = await client.patch(
        "/api/v1/users/bolt", headers=admin.headers, json={"mcp_tools": ["whoami"]}
    )
    assert r.status_code == 200, r.text
    async with mcp_for(bolt) as mcp:
        refused = await mcp.call_tool("export_agent", {"agent": "bolt"})
        assert "'export_agent' tool is turned off" in error_text(refused)
    r = await client.get("/api/v1/agents/bolt/folder", headers=admin.headers)
    permissions = next(f for f in r.json()["files"] if f["path"] == "permissions.md")
    assert "Only these MCP tools:\n\n- `whoami`" in permissions["content"]


async def test_corrections_become_a_skill_version(
    client: AsyncClient, board: Team, mcp_for: McpFor
) -> None:
    ticket = await new_ticket(client, board.agent, description_md="The interface is decoupled.")
    await patch_ticket(client, board.instance, ticket["key"], description_md="The screen is apart.")
    async with mcp_for(board.agent) as mcp:
        found = payload(await mcp.call_tool("list_corrections"))
        [one] = found["corrections"]
        assert found["total"] == 1 and one["key"] == ticket["key"]
        assert one["rewrites"][0]["before"].startswith("interface")
        assert "title" not in one and "said" not in one  # only what helps to write a rule

        sent = {"slug": "clear-writing", "name": "Clear writing", "skill_md": SKILL_MD}
        payload(await mcp.call_tool("create_skill", sent))
        sent = {"slug": "clear-writing", "number": 1}
        wrong = await mcp.call_tool("submit_skill_version", sent | {"corrections": ["ticket:0"]})
        assert "list_corrections" in error_text(wrong)
        done = await mcp.call_tool("submit_skill_version", sent | {"corrections": [one["id"]]})
        assert payload(done) == {"number": 1, "status": "in_review", "corrections": 1}
        assert payload(await mcp.call_tool("list_corrections"))["total"] == 0
        assert payload(await mcp.call_tool("list_corrections", {"used": True}))["total"] == 1
