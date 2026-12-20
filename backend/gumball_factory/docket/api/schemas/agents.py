from pydantic import Field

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
            created_at=user.created_at,
        )


class AgentProfilePatch(Input):
    department: str | None = Field(default=None, max_length=60)
    role: str | None = Field(default=None, max_length=80)
    color: str | None = Field(default=None, description="Hex like #C6F432; null clears it")
