from pydantic import Field

from radicle.docket.api.schemas.skills import SkillOut
from radicle.docket.core.skill_packs import catalog
from radicle.docket.db.models import SkillPackLink
from radicle.docket.services.skill_packs import Change, Changes, Doubt, PackView, doubts
from radicle.platform.api.schemas import Input, Output, UtcDatetime


class PackSkillOut(Output):
    slug: str = Field(description="Its name in the package")
    description: str = Field(description="What it does, in its author's words and shortened")
    kind: str | None = Field(
        description="code, write, visual, security, data or plan; null in one added with a link"
    )
    files: int
    risk: str = Field(
        description="What SkillSpector said: low, medium, high or critical; partial when it could "
        "not finish, and unknown when nobody reviewed it"
    )
    found: list[str] = Field(description="The kinds of finding, most severe first")


class PackInstalled(Output):
    commit: str
    by: str | None
    at: UtcDatetime
    skills: int
    waiting: int = Field(description="Versions of its skills in To approve")


class PackLinkOut(Output):
    """How a package added with a link to GitHub is going."""

    url: str
    ref: str = Field(description="Branch, tag or commit; HEAD for the main branch")
    folder: str = Field(description="Empty for the whole repository")
    state: str = Field(description="reading, ready or failed")
    done: int = Field(description="Skills reviewed so far")
    total: int
    error: str | None = Field(description="Why it could not be read")
    by: str | None
    picture: bool = Field(description="GET /skill-packs/{id}/picture has it")
    left_out: list[str] = Field(description="Skills larger than Radicle takes")
    doubts: list[Doubt] = Field(
        description="What to look at before installing it whole: license, unreviewed, findings"
    )

    @classmethod
    def build(cls, view: PackView, link: SkillPackLink) -> "PackLinkOut":
        return cls(
            url=link.url,
            ref=link.ref,
            folder=link.folder,
            state=link.state,
            done=link.done,
            total=link.total,
            error=link.error,
            by=link.added_by.handle if link.added_by else None,
            picture=link.total > 0,
            left_out=(link.data or {}).get("left_out", []),
            doubts=doubts(view, view.pack.skills) if link.state == "ready" else [],
        )


class SkillPackOut(Output):
    id: str
    name: str
    repo: str = Field(description="owner/name on GitHub")
    commit: str = Field(description="The reviewed commit that gets installed")
    license: str | None = Field(description="Null when it has none GitHub knows")
    about: dict[str, str] = Field(description="What it is for, by language")
    needs: dict[str, str] | None = Field(description="What has to be installed apart")
    off: bool = Field(description="Installed with every skill turned off")
    reviewed_at: str
    reviewer: str | None = Field(description="Null when nobody reviewed it")
    skills: list[PackSkillOut]
    installed: PackInstalled | None
    link: PackLinkOut | None = Field(description="Null in the ones Radicle offers")

    @classmethod
    def build(cls, view: PackView) -> "SkillPackOut":
        p, here, link = view.pack, view.installed, view.link
        waiting = [v for v in view.skills if v.latest and v.latest.status.value == "in_review"]
        return cls(
            id=p.id,
            name=p.name,
            repo=p.repo,
            commit=p.commit,
            license=p.license,
            about=p.about,
            needs=p.needs,
            off=p.off,
            reviewed_at=link.read_at.date().isoformat() if link else catalog().reviewed_at,
            reviewer=link.reviewer if link else catalog().reviewer,
            skills=[
                PackSkillOut(
                    slug=s.slug,
                    description=s.description,
                    kind=s.kind,
                    files=len(s.files),
                    risk=s.risk,
                    found=s.found,
                )
                for s in p.skills
            ],
            installed=PackInstalled(
                commit=here.commit,
                by=here.installed_by.handle if here.installed_by else None,
                at=here.installed_at,
                skills=len(view.skills),
                waiting=len(waiting),
            )
            if here
            else None,
            link=PackLinkOut.build(view, link) if link else None,
        )


class InstalledSkill(SkillOut):
    pack_slug: str = Field(description="Its name in the package")


class SkillPackDetail(SkillPackOut):
    here: list[InstalledSkill] = Field(description="Its skills in this instance")

    @classmethod
    def build(cls, view: PackView) -> "SkillPackDetail":
        here = [
            InstalledSkill(**SkillOut.build(v).model_dump(), pack_slug=str(v.skill.pack_slug))
            for v in view.skills
        ]
        return cls(**SkillPackOut.build(view).model_dump(), here=here)


class PackAdd(Input):
    url: str = Field(
        min_length=3,
        max_length=500,
        description="A public repository on GitHub, or a folder of it: "
        "https://github.com/mattpocock/skills/tree/main/skills",
    )


class PackInstall(Input):
    skills: list[str] | None = Field(
        default=None, max_length=200, description="Only these, by their name in the package"
    )
    accept: bool = Field(
        default=False,
        description="For one added with a link: a person looked at its `doubts` and wants it",
    )


class PackChange(Output):
    slug: str
    action: str = Field(description="new, changed or gone")
    files: list[str]

    @classmethod
    def build(cls, c: Change) -> "PackChange":
        return cls(slug=c.slug, action=c.action, files=c.files)


class PackChanges(Output):
    commit: str = Field(description="Where the repository is now")
    since: str = Field(description="The installed commit")
    skills: list[PackChange]

    @classmethod
    def build(cls, c: Changes) -> "PackChanges":
        return cls(commit=c.commit, since=c.since, skills=[PackChange.build(s) for s in c.skills])


class PackUpdate(Input):
    commit: str = Field(
        pattern=r"^[0-9a-f]{40}$", description="The commit whose changes you looked at"
    )


class PackRemoved(Output):
    skills: list[str]
