from apps.api.src.core.config import get_settings
from apps.api.src.core.errors import ForbiddenError, RateLimitError, UnauthorizedError
from apps.api.src.core.security import constant_time_equal
from apps.api.src.infrastructure.db import get_db
from apps.api.src.infrastructure.redis_client import get_redis
from apps.api.src.modules.identity.dependencies import (
    CurrentUser,
    get_client_ip,
    get_current_user,
)
from apps.api.src.modules.identity.schemas import (
    AuthTokenResponse,
    ChangePasswordRequest,
    ForgotPasswordRequest,
    LoginRequest,
    MessageResponse,
    RegisterRequest,
    ResendVerificationRequest,
    ResetPasswordRequest,
    UserSummary,
    VerifyEmailRequest,
)
from apps.api.src.modules.identity.service import (
    authenticate_user,
    change_password,
    register_user,
    request_password_reset,
    resend_verification,
    reset_password,
    revoke_all_user_sessions,
    revoke_session,
    rotate_refresh_token,
    to_user_summary,
    verify_email,
)
from fastapi import APIRouter, Depends, Request, Response, status
from sqlalchemy.orm import Session

router = APIRouter(prefix="/auth", tags=["Authentication"])


def _check_auth_rate_limit(request: Request, bucket: str) -> None:
    settings = get_settings()
    if not settings.rate_limit_enabled:
        return
    ip = get_client_ip(request) or "unknown"
    allowed, retry_after = get_redis().check_rate_limit(
        f"auth:{bucket}", ip, settings.auth_rate_limit_per_minute, window_seconds=60
    )
    if not allowed:
        raise RateLimitError(
            "Too many requests. Please wait before trying again.",
            details={"retry_after_seconds": retry_after},
        )


def _set_auth_cookies(response: Response, refresh_token: str, csrf_token: str) -> None:
    settings = get_settings()
    max_age = settings.refresh_token_expire_days * 86400
    response.set_cookie(
        key=settings.refresh_cookie_name,
        value=refresh_token,
        httponly=True,
        secure=settings.cookie_secure,
        samesite=settings.cookie_samesite,
        domain=settings.effective_cookie_domain,
        max_age=max_age,
        path=f"{settings.api_v1_prefix}/auth",
    )
    # Readable by browser JS for double-submit CSRF header
    response.set_cookie(
        key=settings.csrf_cookie_name,
        value=csrf_token,
        httponly=False,
        secure=settings.cookie_secure,
        samesite=settings.cookie_samesite,
        domain=settings.effective_cookie_domain,
        max_age=max_age,
        path="/",
    )


def _clear_auth_cookies(response: Response) -> None:
    settings = get_settings()
    response.delete_cookie(
        key=settings.refresh_cookie_name,
        path=f"{settings.api_v1_prefix}/auth",
        domain=settings.effective_cookie_domain,
    )
    response.delete_cookie(
        key=settings.csrf_cookie_name,
        path="/",
        domain=settings.effective_cookie_domain,
    )


@router.post("/register", response_model=UserSummary, status_code=status.HTTP_201_CREATED)
def register(
    payload: RegisterRequest,
    request: Request,
    db: Session = Depends(get_db),
) -> UserSummary:
    _check_auth_rate_limit(request, "register")
    user, _ = register_user(db, payload, ip_address=get_client_ip(request))
    return to_user_summary(user)


@router.post("/verify-email", response_model=UserSummary)
def verify_email_endpoint(
    payload: VerifyEmailRequest,
    request: Request,
    db: Session = Depends(get_db),
) -> UserSummary:
    _check_auth_rate_limit(request, "verify")
    user = verify_email(db, payload.token, ip_address=get_client_ip(request))
    return to_user_summary(user)


@router.post("/resend-verification", response_model=MessageResponse)
def resend_verification_endpoint(
    payload: ResendVerificationRequest,
    request: Request,
    db: Session = Depends(get_db),
) -> MessageResponse:
    _check_auth_rate_limit(request, "resend_verify")
    resend_verification(db, payload.email)
    return MessageResponse(
        message="If an unverified account exists for that email, a verification link has been sent."
    )


@router.post("/login", response_model=AuthTokenResponse)
def login(
    payload: LoginRequest,
    request: Request,
    response: Response,
    db: Session = Depends(get_db),
) -> AuthTokenResponse:
    _check_auth_rate_limit(request, "login")
    user, access_token, expires_in, raw_refresh, csrf_token = authenticate_user(
        db,
        email=payload.email,
        password=payload.password,
        ip_address=get_client_ip(request),
        user_agent=request.headers.get("User-Agent"),
    )
    _set_auth_cookies(response, raw_refresh, csrf_token)
    return AuthTokenResponse(
        access_token=access_token,
        expires_in=expires_in,
        csrf_token=csrf_token,
        user=to_user_summary(user),
    )


@router.post("/refresh", response_model=AuthTokenResponse)
def refresh(
    request: Request,
    response: Response,
    db: Session = Depends(get_db),
) -> AuthTokenResponse:
    settings = get_settings()
    raw_refresh = request.cookies.get(settings.refresh_cookie_name)
    if not raw_refresh:
        raise UnauthorizedError("No refresh session cookie found.", code="missing_refresh_cookie")

    # Defense-in-depth: validate Origin header if sent by browser
    origin = request.headers.get("Origin")
    if origin and origin not in settings.cors_origins:
        raise ForbiddenError("Cross-origin refresh request blocked.", code="invalid_origin")

    # Enforce double-submit CSRF protection when CSRF cookie is present.
    csrf_cookie = request.cookies.get(settings.csrf_cookie_name)
    csrf_header = request.headers.get("X-CSRF-Token")
    if not csrf_cookie or not csrf_header or not constant_time_equal(csrf_cookie, csrf_header):
        raise ForbiddenError("Invalid or missing CSRF token.", code="csrf_invalid")

    try:
        user, access_token, expires_in, new_refresh, new_csrf = rotate_refresh_token(
            db, raw_refresh_token=raw_refresh, ip_address=get_client_ip(request)
        )
    except (UnauthorizedError, ForbiddenError):
        _clear_auth_cookies(response)
        raise

    _set_auth_cookies(response, new_refresh, new_csrf)
    return AuthTokenResponse(
        access_token=access_token,
        expires_in=expires_in,
        csrf_token=new_csrf,
        user=to_user_summary(user),
    )


@router.post("/logout", response_model=MessageResponse)
def logout(
    response: Response,
    current_user: CurrentUser = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> MessageResponse:
    revoke_session(
        db, session_id=current_user.session_id, actor_id=current_user.id, reason="logout"
    )
    _clear_auth_cookies(response)
    return MessageResponse(message="Signed out successfully.")


@router.post("/logout-all", response_model=MessageResponse)
def logout_all(
    response: Response,
    current_user: CurrentUser = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> MessageResponse:
    count = revoke_all_user_sessions(
        db, user_id=current_user.id, actor_id=current_user.id, reason="logout_all"
    )
    db.commit()
    _clear_auth_cookies(response)
    return MessageResponse(message=f"Signed out of {count} active session(s).")


@router.post("/forgot-password", response_model=MessageResponse)
def forgot_password(
    payload: ForgotPasswordRequest,
    request: Request,
    db: Session = Depends(get_db),
) -> MessageResponse:
    _check_auth_rate_limit(request, "forgot_password")
    request_password_reset(db, payload.email, ip_address=get_client_ip(request))
    return MessageResponse(
        message="If an account exists for that email, a password reset link has been sent."
    )


@router.post("/reset-password", response_model=MessageResponse)
def reset_password_endpoint(
    payload: ResetPasswordRequest,
    request: Request,
    db: Session = Depends(get_db),
) -> MessageResponse:
    _check_auth_rate_limit(request, "reset_password")
    reset_password(
        db,
        raw_token=payload.token,
        new_password=payload.new_password,
        ip_address=get_client_ip(request),
    )
    return MessageResponse(
        message="Password has been reset. Please sign in with your new password."
    )


@router.post("/change-password", response_model=MessageResponse)
def change_password_endpoint(
    payload: ChangePasswordRequest,
    current_user: CurrentUser = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> MessageResponse:
    change_password(
        db,
        user_id=current_user.id,
        current_password=payload.current_password,
        new_password=payload.new_password,
        current_session_id=current_user.session_id,
    )
    return MessageResponse(message="Password changed successfully. Other sessions were revoked.")
