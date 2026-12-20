from uuid import UUID

from pydantic import ConfigDict, Field

from gumball_factory.docket.db.models import PromptStatus, PromptVersion
from gumball_factory.docket.services.agents import AgentView
from gumball_factory.platform.api.schemas import Input, Output, UtcDatetime


class AgentOut(Output):
    handle: str
    display_name: str
    is_active: bool
    department: str = Field(description="Free text; the Agents screen groups by it")
    role: str
    color: str | None = Field(description="Hex color of the agent's figure; null uses the default")
    mcp_tools: list[str] | None = Field(description="MCP tools it may call; null means all")
    prompt_in_use: int | None = Field(description="Number of the prompt version it loads")
    prompts_pending: int = Field(description="Prompt versions waiting for a decision")
    tasks_enabled: int = Field(description="Standing tasks that are on")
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
            mcp_tools=user.mcp_tools,
            prompt_in_use=view.prompt_in_use,
            prompts_pending=view.prompts_pending,
            tasks_enabled=view.tasks_enabled,
            created_at=user.created_at,
        )


class AgentProfilePatch(Input):
    department: str | None = Field(default=None, max_length=60)
    role: str | None = Field(default=None, max_length=80)
    color: str | None = Field(default=None, description="Hex like #C6F432; null clears it")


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
