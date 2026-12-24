"""Admin, Integrations, Unsplash (RAD-186, ADR 0060): the access key that turns on Unsplash
photos for covers, stored encrypted and never shown."""

from fastapi import APIRouter
from pydantic import Field

from radicle.platform.api.deps import Db, InstanceAdmin
from radicle.platform.api.schemas import Input, Output
from radicle.platform.services import audit, unsplash

router = APIRouter(tags=["integrations"])


class UnsplashSettingsOut(Output):
    enabled: bool = Field(description="Docs can search Unsplash for covers")
    has_key: bool = Field(description="The key is stored encrypted and never shown")
    app_name: str = Field(description="The app's name on Unsplash, for the credit links")


class UnsplashSettingsIn(Input):
    access_key: str | None = Field(
        default=None, max_length=200, description="Write only; an empty string turns it off"
    )
    app_name: str | None = Field(default=None, max_length=60)


@router.get("/admin/unsplash", response_model=UnsplashSettingsOut)
async def get_unsplash(_: InstanceAdmin, db: Db) -> UnsplashSettingsOut:
    return UnsplashSettingsOut(**(await unsplash.load(db)).view())


@router.put("/admin/unsplash", response_model=UnsplashSettingsOut)
async def put_unsplash(
    body: UnsplashSettingsIn, admin: InstanceAdmin, db: Db
) -> UnsplashSettingsOut:
    """Save the access key of your app on unsplash.com/developers, or remove it."""
    before = (await unsplash.load(db)).view()
    after = (await unsplash.save(db, body.model_dump(exclude_unset=True))).view()
    audit.record(
        db,
        admin,
        "settings.change",
        target_type="instance",
        target_id="unsplash",
        before=before,
        after=after,
    )
    return UnsplashSettingsOut(**after)
