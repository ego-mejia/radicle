"""What someone without an account yet can open: their invitation (RAD-182, ADR 0071)."""

from fastapi import APIRouter, Request, Response

from radicle.docket.api.me import me_out
from radicle.docket.api.schemas.users import InviteAccept, InviteFor, MeOut
from radicle.platform.api.deps import AppSettings, Db, OnThisMac, set_session_cookies
from radicle.platform.api.ratelimit import login_limiter
from radicle.platform.services import audit, auth, invites

router = APIRouter(prefix="/invites", tags=["auth"])


@router.get("/{token}", response_model=InviteFor)
async def get_invite(token: str, request: Request, db: Db, settings: AppSettings) -> InviteFor:
    """Who the link is for. No account needed."""
    ip = request.client.host if request.client else "unknown"
    login_limiter.hit(f"invite:{ip}", settings.login_rate_limit_per_minute * 3)
    invite = await invites.find(db, token)
    return InviteFor(
        handle=invite.user.handle,
        display_name=invite.user.display_name,
        expires_at=invite.expires_at,
    )


@router.post("/{token}", response_model=MeOut)
async def accept_invite(
    token: str,
    body: InviteAccept,
    request: Request,
    response: Response,
    db: Db,
    settings: AppSettings,
    on_mac: OnThisMac,
) -> MeOut:
    """Makes the password and signs them in. The link works once."""
    ip = request.client.host if request.client else "unknown"
    login_limiter.hit(ip, settings.login_rate_limit_per_minute)
    user = await invites.accept(db, token, body.password)
    audit.record(db, user, "user.invite_accept", target_type="user", target_id=user.handle)
    issued = await auth.create_session(
        db,
        user,
        days=settings.session_days,
        ip=ip,
        user_agent=request.headers.get("user-agent"),
    )
    set_session_cookies(response, issued.token, settings)
    return await me_out(db, user, on_mac=on_mac)
