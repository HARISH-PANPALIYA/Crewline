from datetime import UTC, datetime
from uuid import UUID

from apps.api.src.core.config import get_settings
from apps.api.src.infrastructure.db import get_db
from apps.api.src.modules.audit.service import record_audit_event
from apps.api.src.modules.identity.dependencies import CurrentUser, get_current_user
from apps.api.src.modules.identity.models import User, UserSession
from apps.api.src.modules.identity.schemas import MessageResponse, SessionResponse, UserSummary
from apps.api.src.modules.identity.service import (
    revoke_all_user_sessions,
    revoke_session,
    to_user_summary,
)
from fastapi import APIRouter, Depends, Response
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

router = APIRouter(prefix="/users", tags=["Users"])


class UpdateProfileRequest(BaseModel):
    full_name: str | None = Field(default=None, min_length=2, max_length=160)
    phone_e164: str | None = Field(default=None, max_length=20)


@router.get("/me", response_model=UserSummary)
def get_me(
    current_user: CurrentUser = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> UserSummary:
    user = db.execute(select(User).where(User.id == current_user.id)).scalar_one()
    return to_user_summary(user)


@router.patch("/me", response_model=UserSummary)
def update_me(
    payload: UpdateProfileRequest,
    current_user: CurrentUser = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> UserSummary:
    user = db.execute(select(User).where(User.id == current_user.id)).scalar_one()
    before = {"full_name": user.full_name, "phone_e164": user.phone_e164}
    if payload.full_name is not None:
        user.full_name = payload.full_name.strip()
    if payload.phone_e164 is not None:
        user.phone_e164 = payload.phone_e164.strip() or None
    record_audit_event(
        db,
        action="user.profile_updated",
        resource_type="user",
        resource_id=user.id,
        actor_id=current_user.id,
        actor_role=current_user.primary_role,
        before_state=before,
        after_state={"full_name": user.full_name, "phone_e164": user.phone_e164},
    )
    db.commit()
    db.refresh(user)
    return to_user_summary(user)


@router.get("/me/sessions", response_model=list[SessionResponse])
def list_my_sessions(
    current_user: CurrentUser = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list[SessionResponse]:
    sessions = (
        db.execute(
            select(UserSession)
            .where(UserSession.user_id == current_user.id)
            .order_by(UserSession.last_seen_at.desc())
            .limit(30)
        )
        .scalars()
        .all()
    )
    return [
        SessionResponse(
            id=s.id,
            ip_address=str(s.ip_address) if s.ip_address else None,
            user_agent=s.user_agent,
            revoked_at=s.revoked_at,
            created_at=s.created_at,
            last_seen_at=s.last_seen_at,
            is_current=(s.id == current_user.session_id),
        )
        for s in sessions
    ]


@router.delete("/me/sessions/{session_id}", response_model=MessageResponse)
def revoke_my_session(
    session_id: UUID,
    current_user: CurrentUser = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> MessageResponse:
    revoke_session(db, session_id=session_id, actor_id=current_user.id, reason="session_revoked")
    return MessageResponse(message="Session revoked.")


@router.post("/me/deactivate", response_model=MessageResponse)
def deactivate_me(
    response: Response,
    current_user: CurrentUser = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> MessageResponse:
    user = db.execute(select(User).where(User.id == current_user.id)).scalar_one()
    now = datetime.now(UTC)
    user.status = "DEACTIVATED"
    user.deactivated_at = now
    revoke_all_user_sessions(db, user_id=user.id, actor_id=current_user.id, reason="deactivated")
    db.commit()
    settings = get_settings()
    response.delete_cookie(
        key=settings.refresh_cookie_name,
        path=f"{settings.api_v1_prefix}/auth",
        domain=settings.effective_cookie_domain,
    )
    return MessageResponse(message="Your account has been deactivated.")
