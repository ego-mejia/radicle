from pydantic import Field

from radicle.docket.api.schemas.skills import SkillOut
from radicle.docket.core.skill_packs import catalog
from radicle.docket.services.skill_packs import Change, Changes, PackView
from radicle.platform.api.schemas import Input, Output, UtcDatetime


class PackSkillOut(Output):
    slug: str = Field(description="Its name in the package")
    description: str = Field(description="What it does, in its author's words and shortened")
    kind: str | None = Field(
        description="code, write, visual, security, data or plan; null in one added with a link"
    )
    files: int
    risk: str = Field(description="What SkillSpector said: low, medium, high or critical")
    found: list[str] = Field(description="The kinds of finding, most severe first")


class PackInstalled(Output):
    commit: str
    by: str | None
    at: UtcDatetime
    skills: int
    waiting: int = Field(description="Versions of its skills in To approve")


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
    reviewer: str
    skills: list[PackSkillOut]
    installed: PackInstalled | None

    @classmethod
    def build(cls, view: PackView) -> "SkillPackOut":
        p, here = view.pack, view.installed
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
            reviewed_at=catalog().reviewed_at,
            reviewer=catalog().reviewer,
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


class PackInstall(Input):
    skills: list[str] | None = Field(
        default=None, max_length=200, description="Only these, by their name in the package"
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
