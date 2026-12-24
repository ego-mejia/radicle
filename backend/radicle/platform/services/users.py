"""First-run setup, humans and agents."""

from dataclasses import dataclass
from datetime import datetime
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from sqlalchemy import delete, func, select, text, tuple_
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from radicle.platform import mcp_tools, security
from radicle.platform.db.models import Session, User, UserKind
from radicle.platform.errors import Conflict, NotFound, ValidationFailed
from radicle.platform.services import auth
from radicle.platform.services.validation import (
    check_password,
    normalize_display_name,
    normalize_handle,
)

# Serialises concurrent POST /setup calls so only one admin is ever created.
_SETUP_LOCK_KEY = 0x5AD1C1E


@dataclass(frozen=True)
class UserChanges:
    display_name: str | None = None
    timezone: str | None = None
    email: str | None = None
    password: str | None = None
    is_active: bool | None = None
    is_instance_admin: bool | None = None
    # Agents only. `set_mcp_tools` says whether to change them; None then means all tools.
    set_mcp_tools: bool = False
    mcp_tools: list[str] | None = None


def check_timezone(name: str) -> str:
    """An IANA name, such as America/Mexico_City: it decides which day is today for them."""
    try:
        ZoneInfo(name)
    except (ZoneInfoNotFoundError, ValueError, OSError) as exc:
        raise ValidationFailed(
            "Use an IANA time zone name, such as America/Mexico_City.",
            code="bad_timezone",
            errors=[{"field": "timezone", "message": "not a known time zone"}],
        ) from exc
    return name


def check_mcp_tools(names: list[str] | None) -> list[str] | None:
    """The tools an agent may call, in catalog order; None (all tools) stays None."""
    if names is None:
        return None
    known = mcp_tools.known()
    unknown = sorted(set(names) - set(known))
    if unknown:
        raise ValidationFailed(
            f"Unknown MCP tool: {', '.join(unknown)}. GET /api/v1/mcp/tools lists the valid ones.",
            code="unknown_mcp_tool",
            errors=[{"field": "mcp_tools", "message": "unknown tool"}],
        )
    chosen = set(names)
    return [n for n in known if n in chosen]


async def needs_setup(db: AsyncSession) -> bool:
    """True until the first person exists. Agents can come first: some ship with Radicle."""
    count = await db.scalar(
        select(func.count()).select_from(User).where(User.kind == UserKind.human)
    )
    return count == 0


async def create_first_admin(
    db: AsyncSession, *, handle: str, display_name: str, email: str, password: str
) -> User:
    await db.execute(text("SELECT pg_advisory_xact_lock(:k)"), {"k": _SETUP_LOCK_KEY})
    if not await needs_setup(db):
        raise Conflict(
            "Setup is already done. Sign in with an existing account.", code="setup_done"
        )
    return await create_human(
        db,
        handle=handle,
        display_name=display_name,
        email=email,
        password=password,
        is_instance_admin=True,
    )


async def oldest_admin(db: AsyncSession) -> User | None:
    return await db.scalar(
        select(User)
        .where(
            User.kind == UserKind.human,
            User.is_instance_admin.is_(True),
            User.is_active.is_(True),
        )
        .order_by(User.created_at, User.handle)
        .limit(1)
    )


async def is_oldest_admin(db: AsyncSession, user: User) -> bool:
    """The Mac app's owner (ADR 0051, E2)."""
    owner = await oldest_admin(db)
    return owner is not None and owner.id == user.id


async def desktop_owner(db: AsyncSession, *, handle: str, display_name: str) -> tuple[User, bool]:
    """Who the Mac app signs in (ADR 0051, E2): the oldest active human instance admin.

    On the first launch there is nobody yet, so the owner is created as that admin, with no
    password and no email: the Mac app is how they enter. The flag says it was just created.
    """
    await db.execute(text("SELECT pg_advisory_xact_lock(:k)"), {"k": _SETUP_LOCK_KEY})
    owner = await oldest_admin(db)
    if owner is not None:
        return owner, False
    if not await needs_setup(db):
        raise Conflict(
            "This instance has no active admin to open the Mac app as. "
            "Run `radicle reset-password` for an admin or make someone an admin.",
            code="no_owner",
        )
    user = User(
        handle=await _free_handle(db, normalize_handle(handle)),
        display_name=normalize_display_name(display_name),
        email=None,
        kind=UserKind.human,
        password_hash=None,
        is_instance_admin=True,
    )
    return await _insert(db, user), True


async def _free_handle(db: AsyncSession, handle: str) -> str:
    """The handle, or the first free one with a number, e.g. when an agent already has it."""
    candidate, n = handle, 1
    while await db.scalar(select(User.id).where(User.handle == candidate)):
        n += 1
        candidate = f"{handle[: 31 - len(str(n))]}-{n}"
    return candidate


async def create_human(
    db: AsyncSession,
    *,
    handle: str,
    display_name: str,
    email: str,
    password: str | None,
    is_instance_admin: bool = False,
) -> User:
    """Without a password they make their own with a link (see the invites service)."""
    hashed = None if password is None else security.hash_password(check_password(password))
    user = User(
        handle=normalize_handle(handle),
        display_name=normalize_display_name(display_name),
        email=email.strip(),
        kind=UserKind.human,
        password_hash=hashed,
        is_instance_admin=is_instance_admin,
    )
    return await _insert(db, user)


async def create_agent(
    db: AsyncSession,
    *,
    handle: str,
    display_name: str,
    token_name: str,
    mcp_tools: list[str] | None = None,
) -> tuple[User, auth.IssuedToken]:
    user = await create_agent_user(
        db, handle=handle, display_name=display_name, mcp_tools=mcp_tools
    )
    issued = await auth.issue_token(db, user, token_name)
    return user, issued


async def create_agent_user(
    db: AsyncSession, *, handle: str, display_name: str, mcp_tools: list[str] | None = None
) -> User:
    """An agent without a token: an admin issues one to connect it."""
    user = User(
        handle=normalize_handle(handle),
        display_name=normalize_display_name(display_name),
        kind=UserKind.agent,
        mcp_tools=check_mcp_tools(mcp_tools),
    )
    return await _insert(db, user)


async def _insert(db: AsyncSession, user: User) -> User:
    await _ensure_unique(db, handle=user.handle, email=user.email)
    db.add(user)
    try:
        async with db.begin_nested():
            await db.flush()
    except IntegrityError as exc:
        raise Conflict("Handle or email is already taken.", code="duplicate_user") from exc
    return user


async def _ensure_unique(
    db: AsyncSession, *, handle: str | None, email: str | None, exclude: User | None = None
) -> None:
    if handle is not None:
        query = select(User.id).where(User.handle == handle)
        if exclude is not None:
            query = query.where(User.id != exclude.id)
        if await db.scalar(query):
            raise Conflict(
                f"Handle @{handle} is already taken.",
                code="duplicate_handle",
                errors=[{"field": "handle", "message": "already taken"}],
            )
    if email is not None:
        query = select(User.id).where(User.email == email)
        if exclude is not None:
            query = query.where(User.id != exclude.id)
        if await db.scalar(query):
            raise Conflict(
                f"Email {email} is already registered.",
                code="duplicate_email",
                errors=[{"field": "email", "message": "already registered"}],
            )


async def get_by_handle(db: AsyncSession, handle: str) -> User:
    user = await db.scalar(select(User).where(User.handle == handle.lstrip("@").lower()))
    if user is None:
        raise NotFound(f"User @{handle.lstrip('@')} not found.")
    return user


async def list_users(
    db: AsyncSession, *, limit: int, after: tuple[datetime, str] | None
) -> list[User]:
    query = (
        select(User)
        .where(User.kind != UserKind.system)
        .order_by(User.created_at, User.id)
        .limit(limit)
    )
    if after is not None:
        query = query.where(tuple_(User.created_at, User.id) > after)
    return list(await db.scalars(query))


async def update_user(db: AsyncSession, user: User, changes: UserChanges) -> User:
    if changes.display_name is not None:
        user.display_name = normalize_display_name(changes.display_name)
    if changes.timezone is not None:
        user.timezone = check_timezone(changes.timezone)
    if changes.email is not None or changes.password is not None:
        if user.kind is UserKind.agent:
            raise ValidationFailed(
                "Agents have no email or password; they use API tokens.", code="agent_credentials"
            )
    if changes.email is not None:
        email = changes.email.strip()
        await _ensure_unique(db, handle=None, email=email, exclude=user)
        user.email = email
    if changes.password is not None:
        user.password_hash = security.hash_password(check_password(changes.password))
    removing_admin = changes.is_instance_admin is False and user.is_instance_admin
    deactivating_admin = changes.is_active is False and user.is_instance_admin
    if (removing_admin or deactivating_admin) and await _active_admin_count(db) <= 1:
        raise Conflict(
            "This is the last active instance admin. Make someone else admin first.",
            code="last_admin",
        )
    if changes.is_instance_admin is not None:
        if changes.is_instance_admin and user.kind is UserKind.agent:
            raise ValidationFailed("Agents cannot be instance admins.", code="agent_admin")
        user.is_instance_admin = changes.is_instance_admin
    if changes.is_active is not None:
        user.is_active = changes.is_active
    if changes.set_mcp_tools:
        if user.kind is not UserKind.agent:
            raise ValidationFailed(
                "Only agents have MCP tool limits; people follow their project permissions.",
                code="not_an_agent",
                errors=[{"field": "mcp_tools", "message": "agents only"}],
            )
        user.mcp_tools = check_mcp_tools(changes.mcp_tools)
    await db.flush()
    return user


async def change_own_password(
    db: AsyncSession,
    user: User,
    *,
    current_password: str | None,
    new_password: str,
    require_current: bool = True,
) -> None:
    """Set the user's password (ADR 0051, E3).

    Someone without a password sets one without a current one. `require_current=False` is
    for the Mac app, where forgetting it must not lock the owner out.
    """
    if user.password_hash is not None and require_current:
        if current_password is None:
            raise ValidationFailed(
                "Send current_password to set a new password.",
                code="current_password_required",
                errors=[{"field": "current_password", "message": "required"}],
            )
        if not security.verify_password(user.password_hash, current_password):
            raise ValidationFailed(
                "Current password is incorrect.",
                code="wrong_password",
                errors=[{"field": "current_password", "message": "incorrect"}],
            )
    user.password_hash = security.hash_password(check_password(new_password))


async def reset_password(db: AsyncSession, who: str, new_password: str) -> User:
    """For `radicle reset-password` (ADR 0051, E5): a new password, and every session ends."""
    value = who.strip().lstrip("@")
    user = await db.scalar(
        select(User).where(
            User.kind == UserKind.human,
            (User.handle == value.lower()) | (User.email == value),
        )
    )
    if user is None:
        raise NotFound(f"No person with handle or email '{who}'.", code="user_not_found")
    user.password_hash = security.hash_password(check_password(new_password))
    await db.execute(delete(Session).where(Session.user_id == user.id))
    return user


async def _active_admin_count(db: AsyncSession) -> int:
    count = await db.scalar(
        select(func.count())
        .select_from(User)
        .where(User.is_instance_admin.is_(True), User.is_active.is_(True))
    )
    return int(count or 0)
