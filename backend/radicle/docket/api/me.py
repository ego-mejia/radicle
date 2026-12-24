from uuid import UUID

from fastapi import APIRouter, Response
from sqlalchemy.ext.asyncio import AsyncSession

from radicle.docket.api.schemas.users import (
    MeOut,
    MePatch,
    MeProject,
    TokenCreate,
    TokenCreated,
    TokenOut,
    UserOut,
)
from radicle.docket.core.permissions import permissions_for
from radicle.docket.db.models import User
from radicle.docket.services import projects
from radicle.platform.api.deps import CurrentPrincipal, Db, HumanUser, OnThisMac
from radicle.platform.api.schemas import Page
from radicle.platform.services import audit, auth, users

router = APIRouter(prefix="/me", tags=["me"])


async def me_out(db: AsyncSession, user: User, *, on_mac: bool) -> MeOut:
    """`on_mac` says they are in the Mac app and not over its network (ADR 0071)."""
    rows = await projects.list_projects(db, user)
    base = UserOut.model_validate(user).model_dump()
    return MeOut(
        **base,
        timezone=user.timezone,
        has_password=user.password_hash is not None,
        desktop=on_mac and await users.is_oldest_admin(db, user),
        projects=[
            MeProject(
                key=r.project.key,
                name=r.project.name,
                role=r.role,
                permissions=sorted(await permissions_for(db, r.project, r.role)),
            )
            for r in rows
        ],
    )


@router.get("", response_model=MeOut)
async def get_me(principal: CurrentPrincipal, db: Db, on_mac: OnThisMac) -> MeOut:
    """Current user or agent and the projects they belong to, with role."""
    return await me_out(db, principal.user, on_mac=on_mac)


@router.patch("", response_model=MeOut)
async def patch_me(body: MePatch, user: HumanUser, db: Db, on_mac: OnThisMac) -> MeOut:
    if body.new_password is not None:
        # The Mac app doesn't ask its owner for the current one: forgetting it must not lock
        # them out (ADR 0051, E3). Anyone else gets a new link from an admin (ADR 0071).
        owner = on_mac and await users.is_oldest_admin(db, user)
        await users.change_own_password(
            db,
            user,
            current_password=body.current_password,
            new_password=body.new_password,
            require_current=not owner,
        )
    if body.display_name is not None or body.timezone is not None:
        changes = users.UserChanges(display_name=body.display_name, timezone=body.timezone)
        await users.update_user(db, user, changes)
    return await me_out(db, user, on_mac=on_mac)


@router.get("/tokens", response_model=Page[TokenOut])
async def list_my_tokens(user: HumanUser, db: Db) -> Page[TokenOut]:
    tokens = await auth.list_tokens(db, user)
    return Page(items=[TokenOut.model_validate(t) for t in tokens])


@router.post("/tokens", response_model=TokenCreated, status_code=201)
async def create_my_token(body: TokenCreate, user: HumanUser, db: Db) -> TokenCreated:
    """Create a personal token. Its value is returned only in this response."""
    issued = await auth.issue_token(db, user, body.name, body.expires_at)
    audit.record(
        db,
        user,
        "token.create",
        target_type="token",
        target_id=issued.record.id,
        owner=user.handle,
        name=body.name,
    )
    return TokenCreated.from_issued(issued)


@router.delete("/tokens/{token_id}", status_code=204)
async def revoke_my_token(token_id: UUID, user: HumanUser, db: Db) -> Response:
    await auth.revoke_token(db, user, token_id)
    audit.record(
        db, user, "token.revoke", target_type="token", target_id=token_id, owner=user.handle
    )
    return Response(status_code=204)
