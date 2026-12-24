"""Links with which a person makes their password and enters (RAD-182, ADR 0071)."""

import uuid
from collections.abc import Sequence
from dataclasses import dataclass
from datetime import datetime, timedelta

from sqlalchemy import delete, select
from sqlalchemy.ext.asyncio import AsyncSession

from radicle.platform import security
from radicle.platform.db.models import Session, User, UserInvite, UserKind
from radicle.platform.db.models.base import utcnow
from radicle.platform.errors import Conflict, NotFound, ProblemError
from radicle.platform.services import sso
from radicle.platform.services.validation import check_password

LASTS = timedelta(days=7)


@dataclass(frozen=True)
class IssuedInvite:
    token: str  # only here: the database keeps its hash
    expires_at: datetime

    @property
    def path(self) -> str:
        return f"/invite/{self.token}"


async def issue(db: AsyncSession, user: User) -> IssuedInvite:
    """A new link for a person, new or who forgot their password. The one before stops working."""
    if user.kind is not UserKind.human:
        raise Conflict("Agents enter with a token, not with a link.", code="not_a_person")
    if not user.is_active:
        raise Conflict(
            f"@{user.handle} is deactivated. Activate the account first.", code="user_inactive"
        )
    await sso.check_password_login(db, user)
    await db.execute(delete(UserInvite).where(UserInvite.user_id == user.id))
    token = security.generate_session_token()
    invite = UserInvite(
        user_id=user.id, token_hash=security.hash_token(token), expires_at=utcnow() + LASTS
    )
    db.add(invite)
    await db.flush()
    return IssuedInvite(token, invite.expires_at)


async def waiting(db: AsyncSession, users: Sequence[User]) -> dict[uuid.UUID, datetime]:
    """When the open link of each person expires; who has none, or used it, is left out."""
    rows = await db.execute(
        select(UserInvite.user_id, UserInvite.expires_at).where(
            UserInvite.user_id.in_([u.id for u in users]), UserInvite.expires_at > utcnow()
        )
    )
    return {user_id: expires_at for user_id, expires_at in rows}


async def find(db: AsyncSession, token: str) -> UserInvite:
    invite = await db.scalar(
        select(UserInvite).where(UserInvite.token_hash == security.hash_token(token))
    )
    if invite is None or not invite.user.is_active:
        raise NotFound(
            "This link was already used or replaced by a newer one. If you made your password, "
            "sign in; if not, ask for another link.",
            code="invite_not_found",
        )
    if invite.expires_at <= utcnow():
        raise ProblemError(
            "This link expired. Ask whoever invited you for another one.",
            status=410,
            code="invite_expired",
        )
    return invite


async def accept(db: AsyncSession, token: str, password: str) -> User:
    """Sets the password. The link works once, and any session the person had ends."""
    invite = await find(db, token)
    user = invite.user
    await sso.check_password_login(db, user)
    user.password_hash = security.hash_password(check_password(password))
    await db.execute(delete(Session).where(Session.user_id == user.id))
    await db.delete(invite)
    await db.flush()
    return user
