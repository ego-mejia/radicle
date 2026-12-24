from datetime import datetime
from uuid import UUID

from pydantic import ConfigDict, EmailStr, Field

from radicle.docket.db.models import ProjectRole, UserKind
from radicle.platform.api.schemas import Input, Output, UtcDatetime
from radicle.platform.services.auth import IssuedToken

# --- system -------------------------------------------------------------------------------


class Health(Output):
    status: str
    database: str


class Version(Output):
    version: str
    api_version: str


class SetupStatus(Output):
    needs_setup: bool


class SetupIn(Input):
    handle: str
    display_name: str
    email: EmailStr
    password: str = Field(repr=False)


# --- users --------------------------------------------------------------------------------


class UserOut(Output):
    model_config = ConfigDict(from_attributes=True)

    handle: str
    display_name: str
    kind: UserKind
    email: str | None
    is_instance_admin: bool
    is_active: bool
    auth_source: str = "local"
    created_at: UtcDatetime
    mcp_tools: list[str] | None = Field(
        default=None, description="Agents: the MCP tools it may call; null means all of them"
    )


class UserRow(UserOut):
    invite_expires_at: UtcDatetime | None = Field(
        default=None, description="They have a link and have not used it"
    )


class InviteOut(Output):
    url: str = Field(description="Shown only now. It works once")
    expires_at: UtcDatetime


class UserCreated(UserOut):
    invite: InviteOut | None = Field(default=None, description="When no password was sent")


class InviteFor(Output):
    """Who a link is for, before they make their password."""

    handle: str
    display_name: str
    expires_at: UtcDatetime


class InviteAccept(Input):
    password: str = Field(repr=False)


class LocalNetworkIn(Input):
    enabled: bool


class LocalNetworkOut(Output):
    enabled: bool = Field(description="Others on this Mac's network can open Radicle")
    url: str | None = Field(description="Where they open it; null when the Mac is on no network")


class MeProject(Output):
    key: str
    name: str
    role: ProjectRole = Field(description="Effective role: direct or through a group")
    permissions: list[str] = Field(
        default_factory=list, description="What you may do there, from the permission matrix"
    )


class MeOut(UserOut):
    timezone: str | None = Field(
        default=None, description="IANA name; null means the instance's time zone"
    )
    projects: list[MeProject] = Field(default_factory=list)
    has_password: bool = Field(
        default=True, description="False until the person sets one (ADR 0051)"
    )
    desktop: bool = Field(
        default=False,
        description="The owner in the Mac app: they enter without a password (ADR 0051)",
    )


class LoginIn(Input):
    email: str = Field(max_length=320, description="Email, or the handle (ADR 0051)")
    password: str = Field(repr=False)


class MePatch(Input):
    display_name: str | None = None
    timezone: str | None = Field(
        default=None,
        max_length=64,
        description="IANA name, such as America/Mexico_City. The web app keeps it up to date",
    )
    current_password: str | None = Field(default=None, repr=False)
    new_password: str | None = Field(default=None, repr=False)


class UserCreate(Input):
    handle: str
    display_name: str
    email: EmailStr
    password: str | None = Field(
        default=None, repr=False, description="Leave it out: `invite` lets them make their own"
    )
    is_instance_admin: bool = False


class UserPatch(Input):
    display_name: str | None = None
    email: EmailStr | None = None
    password: str | None = Field(default=None, repr=False)
    is_active: bool | None = None
    is_instance_admin: bool | None = None
    mcp_tools: list[str] | None = Field(
        default=None, description="Agents only: MCP tools it may call; null allows all of them"
    )


class AgentCreate(Input):
    handle: str
    display_name: str
    token_name: str = "default"
    mcp_tools: list[str] | None = Field(
        default=None, description="MCP tools it may call; leave it out to allow all of them"
    )


class McpToolOut(Output):
    name: str
    group: str = Field(description="context, find_work, tickets, collaboration, ...")
    read_only: bool = Field(description="Never changes anything")
    description: str


# --- tokens -------------------------------------------------------------------------------


class TokenOut(Output):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    name: str
    prefix: str
    last_used_at: UtcDatetime | None
    expires_at: UtcDatetime | None
    revoked_at: UtcDatetime | None
    created_at: UtcDatetime


class TokenCreated(TokenOut):
    token: str = Field(description="Shown only once; store it now")

    @classmethod
    def from_issued(cls, issued: IssuedToken) -> "TokenCreated":
        return cls.model_validate(
            {**TokenOut.model_validate(issued.record).model_dump(), "token": issued.token}
        )


class TokenCreate(Input):
    name: str
    expires_at: datetime | None = None


class AgentCreated(Output):
    agent: UserOut
    token: TokenCreated
    mcp_url: str
