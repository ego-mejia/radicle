from pydantic import Field

from radicle.docket.api.schemas.tickets import StatusRef
from radicle.docket.db.models import GitHubConnection, GitHubItem, GitHubKind, GitHubState, Ticket
from radicle.docket.services import github, github_api, github_sync
from radicle.docket.services.github_links import TicketGitHub
from radicle.platform.api.schemas import Input, Output, UtcDatetime


class GitHubConnectionOut(Output):
    full_name: str = Field(description="owner/repo on GitHub")
    private: bool
    login: str = Field(description="Whose token it is, on GitHub")
    broad: bool = Field(description="A classic token that opens every repo of its owner")
    issues_to_inbox: bool
    webhook: bool = Field(description="GitHub calls Radicle when something changes")
    synced_at: UtcDatetime | None
    problem: str | None = Field(description="Code of what failed in the last reading")
    problem_detail: str | None

    @classmethod
    def build(cls, c: GitHubConnection) -> "GitHubConnectionOut":
        return cls(
            full_name=c.full_name,
            private=c.private,
            login=c.login,
            broad=c.broad,
            issues_to_inbox=c.issues_to_inbox,
            webhook=c.webhook_secret_encrypted is not None,
            synced_at=c.synced_at,
            problem=c.problem,
            problem_detail=github_sync.PROBLEMS.get(c.problem) if c.problem else None,
        )


class GitHubRepoOut(Output):
    name: str = Field(description="Its name in the project's Context")
    full_name: str
    connection: GitHubConnectionOut | None


class ProjectGitHubOut(Output):
    host: str = Field(description="github.com, or your GitHub Enterprise")
    webhooks: bool = Field(description="False when only this computer reaches Radicle")
    repos: list[GitHubRepoOut]

    @classmethod
    def build(cls, repos: list[github.RepoView]) -> "ProjectGitHubOut":
        return cls(
            host=github_api.host(),
            webhooks=not github.is_local(),
            repos=[
                GitHubRepoOut(
                    name=r.repo.name,
                    full_name=r.full_name,
                    connection=GitHubConnectionOut.build(r.connection) if r.connection else None,
                )
                for r in repos
            ],
        )


class GitHubConnect(Input):
    token: str = Field(
        repr=False,
        max_length=255,
        description="Fine-grained: Issues read and write; Pull requests and Contents read",
    )


class GitHubPatch(Input):
    issues_to_inbox: bool = Field(description="New issues become drafts in the Inbox")


class GitHubWebhookOut(Output):
    url: str
    secret: str = Field(description="Shown only this once")


class GitHubTicketOut(Output):
    key: str
    title: str
    status: StatusRef


class GitHubItemOut(Output):
    repo: str = Field(description="Its name in the project's Context")
    full_name: str
    number: int
    kind: GitHubKind
    state: GitHubState
    title: str
    url: str
    author: str
    draft: bool
    branch: str | None
    base: str | None
    opened_at: UtcDatetime
    changed_at: UtcDatetime
    closed_at: UtcDatetime | None
    tickets: list[GitHubTicketOut] = Field(description="The linked tickets you can see")

    @classmethod
    def build(cls, view: github.ItemView) -> "GitHubItemOut":
        i: GitHubItem = view.item

        def ticket(key: str, t: Ticket) -> GitHubTicketOut:
            status = StatusRef(name=t.status.name, category=t.status.category)
            return GitHubTicketOut(key=key, title=t.title, status=status)

        return cls(
            repo=view.repo,
            full_name=i.connection.full_name,
            number=i.number,
            kind=GitHubKind(i.kind),
            state=GitHubState(i.state),
            title=i.title,
            url=i.url,
            author=i.author,
            draft=i.draft,
            branch=i.branch,
            base=i.base,
            opened_at=i.opened_at,
            changed_at=i.changed_at,
            closed_at=i.closed_at,
            tickets=[ticket(key, t) for key, t in view.tickets],
        )


class GitHubTargetOut(Output):
    repo: str
    full_name: str
    private: bool = Field(description="False: anyone on the internet reads what you open there")
    login: str = Field(description="Whose token it is: GitHub shows them as the author")


class GitHubDraftOut(Output):
    title: str
    body: str


class TicketGitHubOut(Output):
    items: list[GitHubItemOut]
    repos: list[GitHubTargetOut] = Field(description="Where an issue can be opened")
    draft: GitHubDraftOut | None = Field(
        description="What an issue opened from here would say; null on a restricted ticket"
    )

    @classmethod
    def build(cls, found: TicketGitHub) -> "TicketGitHubOut":
        return cls(
            items=[GitHubItemOut.build(v) for v in found.items],
            repos=[
                GitHubTargetOut(
                    repo=c.repo.name, full_name=c.full_name, private=c.private, login=c.login
                )
                for c in found.connections
            ],
            draft=None
            if found.title is None or found.body is None
            else GitHubDraftOut(title=found.title, body=found.body),
        )


class GitHubLinkIn(Input):
    repo: str = Field(description="The repo's name in the project's Context")
    number: int = Field(ge=1, le=2_000_000_000)


class GitHubIssueIn(Input):
    repo: str = Field(description="The repo's name in the project's Context")
    title: str | None = Field(default=None, description="Default: the ticket's title")
    body: str | None = Field(
        default=None,
        max_length=65_000,
        description="Markdown. Default: the ticket's description and the way back to it",
    )
