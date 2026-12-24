from typing import Literal
from uuid import UUID

from pydantic import ConfigDict, Field

from radicle.docket.db.models import PromptEvalCase, PromptStatus, PromptVersion
from radicle.docket.services.agents import AgentView, sprout_of
from radicle.platform.api.schemas import Input, Output, UtcDatetime


class AgentOut(Output):
    handle: str
    display_name: str
    is_active: bool
    department: str = Field(description="Free text; the Agents screen groups by it")
    role: str
    color: str | None = Field(description="Hex color of the agent's figure; null uses the default")
    sprout: str = Field(
        description="Sprout of its figure: leaves, bolt, pixels, magnifier, feather or fan. "
        "Until someone picks one, the one its role suggests"
    )
    mcp_tools: list[str] | None = Field(description="MCP tools it may call; null means all")
    prompt_in_use: int | None = Field(description="Number of the prompt version it loads")
    prompts_pending: int = Field(description="Prompt versions waiting for a decision")
    tasks_enabled: int = Field(description="Standing tasks that are on")
    builtin: bool = Field(
        description="Comes with Radicle (ADR 0056): it only reads, comments and proposes"
    )
    created_at: UtcDatetime

    @classmethod
    def from_view(cls, view: AgentView) -> "AgentOut":
        user, profile = view.user, view.profile
        return cls(
            handle=user.handle,
            display_name=user.display_name,
            is_active=user.is_active,
            department=profile.department if profile else "",
            role=profile.role if profile else "",
            color=profile.color if profile else None,
            sprout=sprout_of(profile),
            mcp_tools=user.mcp_tools,
            prompt_in_use=view.prompt_in_use,
            prompts_pending=view.prompts_pending,
            tasks_enabled=view.tasks_enabled,
            builtin=bool(profile and profile.builtin),
            created_at=user.created_at,
        )


class AgentChangeOut(Output):
    """One change of the agent, from the audit log."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    at: UtcDatetime
    by: str | None = Field(description="Handle of who did it; null is Radicle itself")
    what: Literal[
        "created",
        "imported",
        "updated",
        "turned_on",
        "turned_off",
        "skill_added",
        "skill_removed",
        "prompt_proposed",
        "prompt_approved",
        "prompt_rejected",
        "task_added",
        "task_changed",
        "task_removed",
    ]
    skill: str | None = Field(description="Slug of the skill it got or lost")
    version: int | None = Field(description="Number of the prompt version")
    task: str | None = Field(description="What the task does")
    parts: list[str] = Field(
        description="With updated: display_name, department, role, color, sprout or mcp_tools"
    )


class AgentProfilePatch(Input):
    department: str | None = Field(default=None, max_length=60)
    role: str | None = Field(default=None, max_length=80)
    color: str | None = Field(default=None, description="Hex like #C6F432; null clears it")
    sprout: str | None = Field(
        default=None,
        description="leaves, bolt, pixels, magnifier, feather or fan; null goes back to the "
        "one its role suggests",
    )


class AgentTaskOut(Output):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    trigger: str = Field(description="When it runs, e.g. 'Every Monday, 9:00'")
    action: str = Field(description="What the agent does")
    enabled: bool


class AgentTaskCreate(Input):
    trigger: str = Field(max_length=200)
    action: str = Field(max_length=200)


class AgentTaskPatch(Input):
    trigger: str | None = Field(default=None, max_length=200)
    action: str | None = Field(default=None, max_length=200)
    enabled: bool | None = None


class PromptVersionOut(Output):
    number: int
    body: str
    note: str
    status: PromptStatus
    in_use: bool = Field(description="True for the newest approved version")
    proposed_by: str | None = Field(description="Handle of who proposed it")
    decided_by: str | None = Field(description="Handle of who approved or rejected it")
    created_at: UtcDatetime
    decided_at: UtcDatetime | None

    @classmethod
    def build(cls, version: PromptVersion, *, in_use: bool) -> "PromptVersionOut":
        return cls(
            number=version.number,
            body=version.body,
            note=version.note,
            status=version.status,
            in_use=in_use,
            proposed_by=version.proposed_by.handle if version.proposed_by else None,
            decided_by=version.decided_by.handle if version.decided_by else None,
            created_at=version.created_at,
            decided_at=version.decided_at,
        )


class PromptVersionCreate(Input):
    body: str = Field(max_length=50_000)
    note: str = Field(default="", max_length=200, description="What changes and why")


class EvalResultOut(Output):
    version: int = Field(description="Prompt version number")
    passed: bool
    output: str
    ran_at: UtcDatetime


class EvalCaseOut(Output):
    id: UUID
    name: str
    input: str
    expected: str
    created_at: UtcDatetime
    results: list[EvalResultOut] = Field(description="The last run per version, newest first")

    @classmethod
    def build(cls, case: PromptEvalCase) -> "EvalCaseOut":
        results = sorted(case.results, key=lambda r: r.version.number, reverse=True)
        return cls(
            id=case.id,
            name=case.name,
            input=case.input,
            expected=case.expected,
            created_at=case.created_at,
            results=[
                EvalResultOut(
                    version=r.version.number, passed=r.passed, output=r.output, ran_at=r.ran_at
                )
                for r in results
            ],
        )


class EvalCaseCreate(Input):
    name: str = Field(max_length=120)
    input: str = Field(max_length=20_000, description="What the agent is asked")
    expected: str = Field(default="", max_length=20_000, description="What a good answer does")


class EvalCaseResult(Input):
    case_id: UUID
    passed: bool
    output: str = Field(default="", max_length=20_000, description="What the agent answered")


class EvalRun(Input):
    results: list[EvalCaseResult] = Field(min_length=1, max_length=100)


class EvalScore(Output):
    version: int
    passed: int
    total: int = Field(description="Cases with a result for this version")


class FolderFileOut(Output):
    path: str = Field(description="Path inside the folder, e.g. prompt/PROMPT.md")
    content: str


class AgentFolderOut(Output):
    """The agent as an ICM folder (ADR 0052). Write each file under `root/`."""

    root: str = Field(description="Folder name: the agent's handle")
    files: list[FolderFileOut] = Field(description="AGENTS.md first; agent.json last")
