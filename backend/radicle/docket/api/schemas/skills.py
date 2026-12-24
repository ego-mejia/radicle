from pydantic import Field

from radicle.docket.db.models import SkillStatus, SkillVersion
from radicle.docket.services.skills import SkillView
from radicle.platform.api.schemas import Input, Output, UtcDatetime


class SkillFile(Input):
    path: str = Field(max_length=200, description="Relative path, e.g. SKILL.md or scripts/run.py")
    content: str


class SkillFileOut(Output):
    path: str
    content: str


class SkillVersionOut(Output):
    number: int
    status: SkillStatus
    note: str
    created_by: str | None
    decided_by: str | None
    created_at: UtcDatetime
    decided_at: UtcDatetime | None
    tests_passed: int | None
    tests_total: int | None
    tested_at: UtcDatetime | None
    corrections: int = Field(description="How many corrections of people its rules come from")

    @classmethod
    def build(cls, v: SkillVersion) -> "SkillVersionOut":
        return cls(
            number=v.number,
            status=v.status,
            note=v.note,
            created_by=v.created_by.handle if v.created_by else None,
            decided_by=v.decided_by.handle if v.decided_by else None,
            created_at=v.created_at,
            decided_at=v.decided_at,
            tests_passed=v.tests_passed,
            tests_total=v.tests_total,
            tested_at=v.tested_at,
            corrections=len(v.corrections),
        )


class SkillVersionDetail(SkillVersionOut):
    files: list[SkillFileOut]
    test_log: str | None

    @classmethod
    def build(cls, v: SkillVersion) -> "SkillVersionDetail":
        return cls(
            **SkillVersionOut.build(v).model_dump(),
            files=[SkillFileOut(**f) for f in v.files],
            test_log=v.test_log,
        )


class SkillOut(Output):
    slug: str
    name: str
    description: str
    when_to_use: str
    project: str | None = Field(description="Project key it is labeled with")
    created_by: str | None
    approved_version: int | None = Field(description="The version agents load")
    agents: list[str] = Field(description="Handles of the agents that load it")
    allowed: bool = Field(description="Off, no agent loads it")
    kind: str | None = Field(description="What it is for: code, write, visual, security...")
    pack: str | None = Field(description="The package it came with")
    latest: SkillVersionOut | None
    updated_at: UtcDatetime

    @classmethod
    def build(cls, view: SkillView) -> "SkillOut":
        s = view.skill
        return cls(
            slug=s.slug,
            name=s.name,
            description=s.description,
            when_to_use=s.when_to_use,
            project=s.project.key if s.project else None,
            created_by=s.created_by.handle if s.created_by else None,
            approved_version=view.approved.number if view.approved else None,
            agents=view.agents,
            allowed=s.allowed,
            kind=s.kind,
            pack=s.pack_id,
            latest=SkillVersionOut.build(view.latest) if view.latest else None,
            updated_at=s.updated_at,
        )


class SkillDetail(SkillOut):
    versions: list[SkillVersionOut]

    @classmethod
    def build(cls, view: SkillView) -> "SkillDetail":
        return cls(
            **SkillOut.build(view).model_dump(),
            versions=[SkillVersionOut.build(v) for v in view.versions],
        )


class SkillCreate(Input):
    slug: str = Field(max_length=60, description="Lowercase with dashes, e.g. import-jira")
    name: str = Field(max_length=120)
    description: str = Field(default="", max_length=1000)
    when_to_use: str = Field(default="", max_length=1000, description="When an agent loads it")
    project: str | None = Field(default=None, description="Project key, as a label")
    files: list[SkillFile] = Field(max_length=50)


class SkillDraft(Input):
    files: list[SkillFile] = Field(max_length=50)
    note: str = Field(default="", max_length=200, description="What changes in this version")


class SkillSubmit(Input):
    corrections: list[str] = Field(
        default_factory=list,
        max_length=200,
        description="Ids from GET /corrections its rules come from",
    )
    left_out: list[str] = Field(
        default_factory=list,
        max_length=200,
        description="Ids that were read and leave no rule: they are not offered again",
    )


class SkillAllowed(Input):
    allowed: bool


class SkillTestResult(Input):
    passed: int = Field(ge=0)
    total: int = Field(ge=0)
    log: str = Field(default="", max_length=20_000, description="The console of the run")
