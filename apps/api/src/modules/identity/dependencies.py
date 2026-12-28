import ipaddress
from dataclasses import dataclass
from datetime import UTC, datetime
from uuid import UUID

import jwt
from apps.api.src.core.config import get_settings
from apps.api.src.core.errors import ForbiddenError, UnauthorizedError
from apps.api.src.core.security import decode_access_token
from apps.api.src.infrastructure.db import get_db
from apps.api.src.modules.identity.models import User, UserSession
from apps.api.src.modules.identity.supabase_auth import (
    sync_supabase_user,
    verify_supabase_access_token,
)
from fastapi import Depends, Request
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy import select
from sqlalchemy.orm import Session

_bearer = HTTPBearer(auto_error=False)


@dataclass(frozen=True)
class CurrentUser:
    id: UUID
    email: str
    full_name: str
    roles: frozenset[str]
    session_id: UUID
    status: str

    def has_role(self, role: str) -> bool:
        return role in self.roles

    @property
    def is_admin(self) -> bool:
        return "admin" in self.roles

    @property
    def primary_role(self) -> str:
        for role in ("admin", "professional", "customer"):
            if role in self.roles:
                return role
        return "customer"


def get_client_ip(request: Request) -> str | None:
    forwarded = request.headers.get("X-Forwarded-For")
    candidate = (
        forwarded.split(",")[0].strip()
        if forwarded
        else (request.client.host if request.client else None)
    )
    if not candidate:
        return None
    try:
        return str(ipaddress.ip_address(candidate))
    except ValueError:
        return None


def get_current_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(_bearer),
    db: Session = Depends(get_db),
) -> CurrentUser:
    if credentials is None or credentials.scheme.lower() != "bearer":
        raise UnauthorizedError("Authentication credentials were not provided.")

    settings = get_settings()
    if settings.auth_provider == "supabase":
        payload = verify_supabase_access_token(credentials.credentials)
        user = sync_supabase_user(db, payload)
        if user.status == "SUSPENDED":
            raise ForbiddenError("Account is suspended. Contact support.", code="account_suspended")
        if user.status == "DEACTIVATED":
            raise UnauthorizedError("Account has been deactivated.")
        return CurrentUser(
            id=user.id,
            email=user.email,
            full_name=user.full_name,
            roles=frozenset(user.role_codes),
            session_id=user.id,
            status=user.status,
        )

    try:
        payload = decode_access_token(credentials.credentials)
        user_id = UUID(str(payload["sub"]))
        session_id = UUID(str(payload["sid"]))
    except (jwt.PyJWTError, ValueError, KeyError) as exc:
        raise UnauthorizedError("Invalid or expired access token.") from exc

    session = db.execute(
        select(UserSession).where(UserSession.id == session_id, UserSession.user_id == user_id)
    ).scalar_one_or_none()
    if session is None or session.revoked_at is not None:
        raise UnauthorizedError("Session has been revoked or expired.")

    user = db.execute(select(User).where(User.id == user_id)).scalar_one_or_none()
    if user is None:
        raise UnauthorizedError("User account no longer exists.")
    if user.status == "SUSPENDED":
        raise ForbiddenError("Account is suspended. Contact support.", code="account_suspended")
    if user.status == "DEACTIVATED":
        raise UnauthorizedError("Account has been deactivated.")

    session.last_seen_at = datetime.now(UTC)
    db.commit()

    return CurrentUser(
        id=user.id,
        email=user.email,
        full_name=user.full_name,
        roles=frozenset(user.role_codes),
        session_id=session.id,
        status=user.status,
    )


def require_roles(*allowed_roles: str):
    def dependency(current_user: CurrentUser = Depends(get_current_user)) -> CurrentUser:
        if not any(current_user.has_role(r) for r in allowed_roles):
            raise ForbiddenError("You do not have permission to perform this action.")
        return current_user

    return dependency


def get_optional_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(_bearer),
    db: Session = Depends(get_db),
) -> CurrentUser | None:
    if credentials is None:
        return None
    try:
        return get_current_user(credentials=credentials, db=db)
    except (UnauthorizedError, ForbiddenError):
        return None
