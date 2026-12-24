from fastapi import APIRouter, Request, Response

from radicle.docket.api.me import me_out
from radicle.docket.api.schemas.users import LoginIn, MeOut
from radicle.platform.api.deps import (
    AppSettings,
    CurrentPrincipal,
    Db,
    OnThisMac,
    clear_session_cookies,
    set_session_cookies,
)
from radicle.platform.api.ratelimit import login_limiter
from radicle.platform.errors import ProblemError, ValidationFailed
from radicle.platform.services import audit, auth, sso

router = APIRouter(prefix="/auth", tags=["auth"])


@router.post("/login", response_model=MeOut)
async def login(
    body: LoginIn,
    request: Request,
    response: Response,
    db: Db,
    settings: AppSettings,
    on_mac: OnThisMac,
) -> MeOut:
    """Sign in with email (or handle) and password. Agents cannot sign in; they use API tokens."""
    ip = request.client.host if request.client else "unknown"
    login_limiter.hit(ip, settings.login_rate_limit_per_minute)
    try:
        user = await auth.authenticate_password(db, str(body.email), body.password)
        await sso.check_password_login(db, user)
    except ProblemError as exc:
        # Kept even though the request fails.
        audit.record(
            db,
            None,
            "user.login_failed",
            target_type="user",
            target_id=str(body.email).lower(),
            reason=exc.code,
        )
        await db.commit()
        raise
    audit.record(
        db, user, "user.login", target_type="user", target_id=user.handle, method="password"
    )
    issued = await auth.create_session(
        db,
        user,
        days=settings.session_days,
        ip=ip,
        user_agent=request.headers.get("user-agent"),
    )
    set_session_cookies(response, issued.token, settings)
    return await me_out(db, user, on_mac=on_mac)


@router.post("/logout", status_code=204)
async def logout(principal: CurrentPrincipal, response: Response, db: Db) -> Response:
    if principal.session_token is None:
        raise ValidationFailed(
            "Logout only applies to browser sessions; revoke tokens instead.", code="not_a_session"
        )
    await auth.delete_session(db, principal.session_token)
    response.status_code = 204
    clear_session_cookies(response)
    return response
