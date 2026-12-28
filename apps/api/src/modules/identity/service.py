import uuid
from datetime import UTC, datetime, timedelta
from uuid import UUID

from apps.api.src.core.config import get_settings
from apps.api.src.core.errors import (
    ConflictError,
    ForbiddenError,
    NotFoundError,
    UnauthorizedError,
    ValidationAppError,
)
from apps.api.src.core.security import (
    create_access_token,
    generate_opaque_token,
    hash_password,
    hash_token,
    needs_password_rehash,
    verify_password,
)
from apps.api.src.infrastructure.email import send_email
from apps.api.src.modules.audit.service import record_audit_event
from apps.api.src.modules.identity.models import (
    EmailVerification,
    PasswordResetToken,
    RefreshToken,
    Role,
    User,
    UserRole,
    UserSession,
)
from apps.api.src.modules.identity.schemas import (
    RegisterRequest,
    UserSummary,
)
from apps.api.src.modules.notifications.service import enqueue_outbox_event
from sqlalchemy import func, select
from sqlalchemy.orm import Session

# Pre-computed dummy hash to equalize timing when email does not exist on login.
_DUMMY_HASH = hash_password("DummyTimingGuard!9")


def to_user_summary(user: User) -> UserSummary:
    return UserSummary(
        id=user.id,
        email=user.email,
        full_name=user.full_name,
        phone_e164=user.phone_e164,
        status=user.status,
        roles=user.role_codes,
        email_verified_at=user.email_verified_at,
        last_login_at=user.last_login_at,
        created_at=user.created_at,
    )


def _ensure_role(db: Session, code: str) -> Role:
    role = db.execute(select(Role).where(Role.code == code)).scalar_one_or_none()
    if role is None:
        raise ValidationAppError(f"Role '{code}' is not configured in database.")
    return role


def _issue_verification_token(db: Session, user: User) -> str:
    settings = get_settings()
    raw = generate_opaque_token(32)
    ev = EmailVerification(
        user_id=user.id,
        token_hash=hash_token(raw),
        expires_at=datetime.now(UTC) + timedelta(hours=settings.email_verification_expire_hours),
    )
    db.add(ev)
    return raw


def _dispatch_verification_email(user_email: str, full_name: str, raw_token: str) -> None:
    settings = get_settings()
    verify_url = f"{settings.app_public_url}/verify-email?token={raw_token}"
    send_email(
        to_email=user_email,
        subject=f"Verify your {settings.app_name} account",
        text_body=(
            f"Hello {full_name},\n\n"
            f"Please verify your {settings.app_name} account by opening this link:\n"
            f"{verify_url}\n\n"
            f"This link expires in {settings.email_verification_expire_hours} hours.\n"
            f"If you did not create this account, you can ignore this email.\n"
        ),
        html_body=(
            f"<p>Hello {full_name},</p>"
            f"<p>Please verify your <strong>{settings.app_name}</strong> account:</p>"
            f'<p><a href="{verify_url}">Verify Email Address</a></p>'
            f"<p>This link expires in {settings.email_verification_expire_hours} hours.</p>"
        ),
    )


def register_user(
    db: Session,
    payload: RegisterRequest,
    *,
    ip_address: str | None = None,
) -> tuple[User, str]:
    existing = db.execute(
        select(User).where(func.lower(User.email) == payload.email.lower())
    ).scalar_one_or_none()
    if existing is not None:
        raise ConflictError(
            "An account with this email address already exists.", code="email_exists"
        )

    role = _ensure_role(db, payload.role)
    user = User(
        email=payload.email.lower(),
        password_hash=hash_password(payload.password),
        full_name=payload.full_name,
        phone_e164=payload.phone_e164,
        status="PENDING_VERIFICATION",
    )
    db.add(user)
    db.flush()

    db.add(UserRole(user_id=user.id, role_id=role.id))
    raw_token = _issue_verification_token(db, user)

    record_audit_event(
        db,
        action="auth.register",
        resource_type="user",
        resource_id=user.id,
        actor_id=user.id,
        actor_role=payload.role,
        ip_address=ip_address,
        after_state={"email": user.email, "role": payload.role, "status": user.status},
    )
    enqueue_outbox_event(
        db,
        aggregate_type="user",
        aggregate_id=user.id,
        event_type="user.registered",
        payload={
            "user_id": str(user.id),
            "email": user.email,
            "full_name": user.full_name,
            "role": payload.role,
        },
        dedup_key=f"user.registered:{user.id}",
    )
    db.commit()
    db.refresh(user)

    # Send verification email immediately in local dev / SMTP so verification works even without worker running.
    _dispatch_verification_email(user.email, user.full_name, raw_token)
    return user, raw_token


def verify_email(db: Session, raw_token: str, *, ip_address: str | None = None) -> User:
    token_h = hash_token(raw_token)
    ev = db.execute(
        select(EmailVerification).where(EmailVerification.token_hash == token_h).with_for_update()
    ).scalar_one_or_none()
    if ev is None or ev.consumed_at is not None:
        raise ValidationAppError(
            "Invalid or already used verification token.", code="invalid_token"
        )
    if ev.expires_at < datetime.now(UTC):
        raise ValidationAppError("Verification token has expired.", code="token_expired")

    user = db.execute(select(User).where(User.id == ev.user_id).with_for_update()).scalar_one()
    now = datetime.now(UTC)
    ev.consumed_at = now
    user.email_verified_at = now
    if user.status == "PENDING_VERIFICATION":
        user.status = "ACTIVE"

    record_audit_event(
        db,
        action="auth.email_verified",
        resource_type="user",
        resource_id=user.id,
        actor_id=user.id,
        actor_role=user.role_codes[0] if user.role_codes else None,
        ip_address=ip_address,
    )
    db.commit()
    db.refresh(user)
    return user


def resend_verification(db: Session, email: str) -> None:
    user = db.execute(
        select(User).where(func.lower(User.email) == email.lower())
    ).scalar_one_or_none()
    if user is None or user.status != "PENDING_VERIFICATION":
        return
    raw_token = _issue_verification_token(db, user)
    db.commit()
    _dispatch_verification_email(user.email, user.full_name, raw_token)


def authenticate_user(
    db: Session,
    *,
    email: str,
    password: str,
    ip_address: str | None = None,
    user_agent: str | None = None,
) -> tuple[User, str, int, str, str]:
    """Return (user, access_token, expires_in, raw_refresh_token, csrf_token)."""
    user = db.execute(
        select(User).where(func.lower(User.email) == email.lower())
    ).scalar_one_or_none()
    if user is None:
        verify_password(password, _DUMMY_HASH)
        raise UnauthorizedError("Invalid email or password.", code="invalid_credentials")

    if not verify_password(password, user.password_hash):
        record_audit_event(
            db,
            action="auth.login_failed",
            resource_type="user",
            resource_id=user.id,
            actor_id=user.id,
            ip_address=ip_address,
        )
        db.commit()
        raise UnauthorizedError("Invalid email or password.", code="invalid_credentials")

    if user.status == "PENDING_VERIFICATION":
        raise ForbiddenError(
            "Please verify your email address before signing in.",
            code="email_not_verified",
        )
    if user.status == "SUSPENDED":
        raise ForbiddenError("Your account has been suspended.", code="account_suspended")
    if user.status == "DEACTIVATED":
        raise ForbiddenError("Your account has been deactivated.", code="account_deactivated")

    if needs_password_rehash(user.password_hash):
        user.password_hash = hash_password(password)

    now = datetime.now(UTC)
    user.last_login_at = now

    session = UserSession(
        user_id=user.id,
        ip_address=ip_address,
        user_agent=(user_agent or "")[:512] or None,
    )
    db.add(session)
    db.flush()

    settings = get_settings()
    raw_refresh = generate_opaque_token(48)
    family_id = uuid.uuid4()
    rt = RefreshToken(
        session_id=session.id,
        family_id=family_id,
        token_hash=hash_token(raw_refresh),
        expires_at=now + timedelta(days=settings.refresh_token_expire_days),
    )
    db.add(rt)

    access_token, expires_in = create_access_token(
        user_id=user.id,
        session_id=session.id,
        roles=user.role_codes,
        email=user.email,
    )
    csrf_token = generate_opaque_token(24)

    record_audit_event(
        db,
        action="auth.login",
        resource_type="session",
        resource_id=session.id,
        actor_id=user.id,
        actor_role=user.role_codes[0] if user.role_codes else None,
        ip_address=ip_address,
    )
    db.commit()
    db.refresh(user)
    return user, access_token, expires_in, raw_refresh, csrf_token


def rotate_refresh_token(
    db: Session,
    *,
    raw_refresh_token: str,
    ip_address: str | None = None,
) -> tuple[User, str, int, str, str]:
    token_h = hash_token(raw_refresh_token)
    rt = db.execute(
        select(RefreshToken).where(RefreshToken.token_hash == token_h).with_for_update()
    ).scalar_one_or_none()
    if rt is None:
        raise UnauthorizedError("Invalid refresh token.", code="invalid_refresh_token")

    now = datetime.now(UTC)
    session = db.execute(
        select(UserSession).where(UserSession.id == rt.session_id).with_for_update()
    ).scalar_one()

    # Reuse detection: if token was already revoked, revoke entire family + session!
    if rt.revoked_at is not None:
        family_tokens = (
            db.execute(
                select(RefreshToken)
                .where(RefreshToken.family_id == rt.family_id, RefreshToken.revoked_at.is_(None))
                .with_for_update()
            )
            .scalars()
            .all()
        )
        for tok in family_tokens:
            tok.revoked_at = now
        session.revoked_at = now
        session.revoked_reason = "refresh_token_reuse_detected"
        record_audit_event(
            db,
            action="auth.refresh_reuse_detected",
            resource_type="session",
            resource_id=session.id,
            actor_id=session.user_id,
            ip_address=ip_address,
        )
        db.commit()
        raise UnauthorizedError(
            "Refresh token reuse detected. Please sign in again.", code="token_reuse_detected"
        )

    if rt.expires_at < now or session.revoked_at is not None:
        raise UnauthorizedError(
            "Session has expired. Please sign in again.", code="session_expired"
        )

    user = db.execute(select(User).where(User.id == session.user_id)).scalar_one()
    if user.status != "ACTIVE":
        session.revoked_at = now
        session.revoked_reason = f"user_status_{user.status.lower()}"
        rt.revoked_at = now
        db.commit()
        raise ForbiddenError("Account is not active.", code="account_inactive")

    settings = get_settings()
    new_raw = generate_opaque_token(48)
    new_rt = RefreshToken(
        session_id=session.id,
        family_id=rt.family_id,
        token_hash=hash_token(new_raw),
        expires_at=now + timedelta(days=settings.refresh_token_expire_days),
    )
    db.add(new_rt)
    db.flush()

    rt.revoked_at = now
    rt.replaced_by_id = new_rt.id
    session.last_seen_at = now

    access_token, expires_in = create_access_token(
        user_id=user.id,
        session_id=session.id,
        roles=user.role_codes,
        email=user.email,
    )
    csrf_token = generate_opaque_token(24)
    db.commit()
    return user, access_token, expires_in, new_raw, csrf_token


def revoke_session(
    db: Session, *, session_id: UUID, actor_id: UUID, reason: str = "logout"
) -> None:
    session = db.execute(
        select(UserSession).where(UserSession.id == session_id, UserSession.user_id == actor_id)
    ).scalar_one_or_none()
    if session is None:
        raise NotFoundError("Session not found.")
    now = datetime.now(UTC)
    session.revoked_at = now
    session.revoked_reason = reason
    tokens = (
        db.execute(
            select(RefreshToken).where(
                RefreshToken.session_id == session.id, RefreshToken.revoked_at.is_(None)
            )
        )
        .scalars()
        .all()
    )
    for tok in tokens:
        tok.revoked_at = now
    record_audit_event(
        db,
        action=f"auth.{reason}",
        resource_type="session",
        resource_id=session.id,
        actor_id=actor_id,
    )
    db.commit()


def revoke_all_user_sessions(
    db: Session, *, user_id: UUID, actor_id: UUID, reason: str = "logout_all"
) -> int:
    now = datetime.now(UTC)
    sessions = (
        db.execute(
            select(UserSession).where(
                UserSession.user_id == user_id, UserSession.revoked_at.is_(None)
            )
        )
        .scalars()
        .all()
    )
    session_ids = [s.id for s in sessions]
    for s in sessions:
        s.revoked_at = now
        s.revoked_reason = reason
    if session_ids:
        tokens = (
            db.execute(
                select(RefreshToken).where(
                    RefreshToken.session_id.in_(session_ids), RefreshToken.revoked_at.is_(None)
                )
            )
            .scalars()
            .all()
        )
        for tok in tokens:
            tok.revoked_at = now
    record_audit_event(
        db,
        action=f"auth.{reason}",
        resource_type="user",
        resource_id=user_id,
        actor_id=actor_id,
        after_state={"revoked_sessions": len(session_ids)},
    )
    return len(session_ids)


def request_password_reset(db: Session, email: str, *, ip_address: str | None = None) -> None:
    user = db.execute(
        select(User).where(func.lower(User.email) == email.lower())
    ).scalar_one_or_none()
    if user is None or user.status in ("DEACTIVATED",):
        return
    settings = get_settings()
    raw = generate_opaque_token(32)
    prt = PasswordResetToken(
        user_id=user.id,
        token_hash=hash_token(raw),
        expires_at=datetime.now(UTC) + timedelta(minutes=settings.password_reset_expire_minutes),
    )
    db.add(prt)
    record_audit_event(
        db,
        action="auth.password_reset_requested",
        resource_type="user",
        resource_id=user.id,
        actor_id=user.id,
        ip_address=ip_address,
    )
    db.commit()
    reset_url = f"{settings.app_public_url}/reset-password?token={raw}"
    send_email(
        to_email=user.email,
        subject=f"Reset your {settings.app_name} password",
        text_body=(
            f"Hello {user.full_name},\n\n"
            f"Use this link to reset your password:\n{reset_url}\n\n"
            f"This link expires in {settings.password_reset_expire_minutes} minutes.\n"
            f"If you did not request a reset, ignore this email.\n"
        ),
    )


def reset_password(
    db: Session, *, raw_token: str, new_password: str, ip_address: str | None = None
) -> None:
    token_h = hash_token(raw_token)
    prt = db.execute(
        select(PasswordResetToken).where(PasswordResetToken.token_hash == token_h).with_for_update()
    ).scalar_one_or_none()
    if prt is None or prt.consumed_at is not None:
        raise ValidationAppError("Invalid or already used reset token.", code="invalid_token")
    if prt.expires_at < datetime.now(UTC):
        raise ValidationAppError("Password reset token has expired.", code="token_expired")

    user = db.execute(select(User).where(User.id == prt.user_id).with_for_update()).scalar_one()
    prt.consumed_at = datetime.now(UTC)
    user.password_hash = hash_password(new_password)
    revoke_all_user_sessions(db, user_id=user.id, actor_id=user.id, reason="password_reset")
    record_audit_event(
        db,
        action="auth.password_reset_completed",
        resource_type="user",
        resource_id=user.id,
        actor_id=user.id,
        ip_address=ip_address,
    )
    db.commit()


def change_password(
    db: Session,
    *,
    user_id: UUID,
    current_password: str,
    new_password: str,
    current_session_id: UUID,
) -> None:
    user = db.execute(select(User).where(User.id == user_id).with_for_update()).scalar_one()
    if not verify_password(current_password, user.password_hash):
        raise UnauthorizedError("Current password is incorrect.", code="invalid_credentials")
    user.password_hash = hash_password(new_password)
    # Revoke all OTHER sessions
    now = datetime.now(UTC)
    others = (
        db.execute(
            select(UserSession).where(
                UserSession.user_id == user_id,
                UserSession.id != current_session_id,
                UserSession.revoked_at.is_(None),
            )
        )
        .scalars()
        .all()
    )
    for s in others:
        s.revoked_at = now
        s.revoked_reason = "password_changed"
    record_audit_event(
        db,
        action="auth.password_changed",
        resource_type="user",
        resource_id=user_id,
        actor_id=user_id,
    )
    db.commit()
