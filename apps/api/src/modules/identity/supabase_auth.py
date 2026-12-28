"""Supabase JWT (ES256/RS256 via JWKS) verification & local user provisioning."""

from datetime import UTC, datetime
from functools import lru_cache
from typing import Any
from uuid import UUID

import jwt
from apps.api.src.core.config import get_settings
from apps.api.src.core.errors import UnauthorizedError
from apps.api.src.core.security import generate_opaque_token, hash_password
from apps.api.src.modules.catalog.models import Service
from apps.api.src.modules.identity.models import Role, User, UserRole
from apps.api.src.modules.professionals.models import ProfessionalProfile, ProfessionalService
from jwt import PyJWKClient
from sqlalchemy import select
from sqlalchemy.orm import Session


@lru_cache(maxsize=2)
def _get_jwks_client(jwks_url: str) -> PyJWKClient:
    return PyJWKClient(jwks_url, cache_jwk_set=True, lifespan=3600)


def verify_supabase_access_token(token: str) -> dict[str, Any]:
    settings = get_settings()
    if not settings.supabase_url:
        raise UnauthorizedError("Supabase URL is not configured on the backend.")
    base = settings.supabase_url.rstrip("/")
    jwks_url = f"{base}/auth/v1/.well-known/jwks.json"
    issuer = f"{base}/auth/v1"
    try:
        signing_key = _get_jwks_client(jwks_url).get_signing_key_from_jwt(token)
        payload: dict[str, Any] = jwt.decode(
            token,
            signing_key.key,
            algorithms=["ES256", "RS256"],
            audience="authenticated",
            issuer=issuer,
            options={"require": ["sub", "exp", "iss"]},
        )
        return payload
    except jwt.PyJWTError as exc:
        raise UnauthorizedError("Invalid or expired Supabase access token.") from exc


def sync_supabase_user(db: Session, payload: dict[str, Any]) -> User:
    """Ensure a local `users` row exists matching the verified Supabase `sub` UUID.

    Security invariant: never grant `admin` role from client-supplied `user_metadata`.
    Admin privileges must be granted strictly via DB / `scripts/create_admin.py`.
    """
    user_id = UUID(str(payload["sub"]))
    email = str(payload.get("email") or "").strip().lower()
    if not email:
        raise UnauthorizedError("Supabase token is missing email claim.")

    meta = payload.get("user_metadata") or {}
    if not isinstance(meta, dict):
        meta = {}

    user = db.execute(select(User).where(User.id == user_id)).scalar_one_or_none()
    if user is None:
        # Also check if a user was pre-created by email (e.g. admin bootstrap)
        existing_by_email = db.execute(
            select(User).where(User.email == email)
        ).scalar_one_or_none()
        if existing_by_email is not None:
            return existing_by_email

        requested_role = str(meta.get("role") or "customer").lower()
        safe_role = "professional" if requested_role == "professional" else "customer"
        full_name = str(meta.get("full_name") or email.split("@")[0]).strip()[:160] or "User"
        phone = str(meta.get("phone_e164") or "").strip()[:20] or None

        role = db.execute(select(Role).where(Role.code == safe_role)).scalar_one()
        user = User(
            id=user_id,
            email=email,
            # Random unguessable hash — Supabase manages real password auth.
            password_hash=hash_password(generate_opaque_token(32)),
            full_name=full_name,
            phone_e164=phone,
            status="ACTIVE",
            email_verified_at=datetime.now(UTC),
            last_login_at=datetime.now(UTC),
        )
        db.add(user)
        db.flush()
        db.add(UserRole(user_id=user.id, role_id=role.id))

        # Auto-seed professional profile + chosen blue-collar trade(s) on first worker login
        if safe_role == "professional":
            city = str(meta.get("city") or "").strip()[:120]
            pro = ProfessionalProfile(
                user_id=user.id,
                display_name=full_name,
                headline=str(meta.get("headline") or "Skilled Service Professional")[:200],
                city=city,
                country_code="IN",
                is_accepting_bookings=True,
                verification_status="UNVERIFIED",
            )
            db.add(pro)
            db.flush()
            selected_ids = meta.get("service_ids") or []
            if isinstance(selected_ids, list):
                for raw_sid in selected_ids[:10]:
                    try:
                        sid = UUID(str(raw_sid))
                    except ValueError:
                        continue
                    svc = db.execute(
                        select(Service).where(Service.id == sid, Service.is_active.is_(True))
                    ).scalar_one_or_none()
                    if svc is not None:
                        db.add(
                            ProfessionalService(
                                professional_id=pro.id,
                                service_id=svc.id,
                                pricing_model="QUOTE",
                                currency_code="INR",
                                is_active=True,
                            )
                        )
        db.commit()
        db.refresh(user)
    return user
