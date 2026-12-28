from datetime import UTC, datetime
from typing import Any, Literal
from uuid import UUID

from apps.api.src.core.errors import ConflictError, NotFoundError
from apps.api.src.core.pagination import PageResponse
from apps.api.src.infrastructure.db import get_db
from apps.api.src.infrastructure.redis_client import get_redis
from apps.api.src.modules.admin.models import SystemSetting
from apps.api.src.modules.audit.models import AuditLog
from apps.api.src.modules.audit.service import record_audit_event
from apps.api.src.modules.bookings.models import Booking
from apps.api.src.modules.bookings.service import serialize_booking
from apps.api.src.modules.catalog.models import Service, ServiceCategory, Skill
from apps.api.src.modules.disputes.models import Dispute
from apps.api.src.modules.identity.dependencies import CurrentUser, require_roles
from apps.api.src.modules.identity.models import User
from apps.api.src.modules.identity.schemas import UserSummary
from apps.api.src.modules.identity.service import revoke_all_user_sessions, to_user_summary
from apps.api.src.modules.notifications.models import OutboxEvent
from apps.api.src.modules.notifications.service import create_in_app_notification
from apps.api.src.modules.professionals.models import ProfessionalProfile, ProfessionalVerification
from apps.api.src.modules.professionals.routes import ProVerificationResponse
from apps.api.src.modules.reviews.models import Review
from apps.api.src.modules.reviews.routes import ReviewOut
from fastapi import APIRouter, Depends, Query
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import func, select
from sqlalchemy.orm import Session

router = APIRouter(prefix="/admin", tags=["Administration"])


class AdminOverviewResponse(BaseModel):
    total_users: int
    active_users: int
    suspended_users: int
    total_professionals: int
    verified_professionals: int
    pending_verifications: int
    total_categories: int
    total_services: int
    total_skills: int
    total_bookings: int
    bookings_by_status: dict[str, int]
    open_disputes: int
    total_reviews: int
    pending_outbox_events: int
    failed_outbox_events: int


class UserStatusUpdateRequest(BaseModel):
    status: Literal["ACTIVE", "SUSPENDED"]
    reason: str = Field(min_length=3, max_length=500)


class VerificationDecisionRequest(BaseModel):
    decision: Literal["APPROVED", "REJECTED", "REVOKED"]
    decision_notes: str = Field(default="", max_length=2000)


class SettingUpdateRequest(BaseModel):
    value: dict[str, Any]
    description: str = ""


class SettingOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    key: str
    value: dict[str, Any]
    description: str
    updated_at: datetime


class AuditLogOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: UUID
    actor_id: UUID | None
    actor_role: str | None
    action: str
    resource_type: str
    resource_id: str | None
    ip_address: str | None
    request_id: str | None
    before_state: dict[str, Any] | None
    after_state: dict[str, Any] | None
    created_at: datetime


@router.get("/overview", response_model=AdminOverviewResponse)
def admin_overview(
    admin: CurrentUser = Depends(require_roles("admin")),
    db: Session = Depends(get_db),
) -> AdminOverviewResponse:
    status_rows = db.execute(
        select(Booking.status, func.count(Booking.id)).group_by(Booking.status)
    ).all()
    return AdminOverviewResponse(
        total_users=db.execute(select(func.count(User.id))).scalar_one(),
        active_users=db.execute(
            select(func.count(User.id)).where(User.status == "ACTIVE")
        ).scalar_one(),
        suspended_users=db.execute(
            select(func.count(User.id)).where(User.status == "SUSPENDED")
        ).scalar_one(),
        total_professionals=db.execute(select(func.count(ProfessionalProfile.id))).scalar_one(),
        verified_professionals=db.execute(
            select(func.count(ProfessionalProfile.id)).where(
                ProfessionalProfile.verification_status == "VERIFIED"
            )
        ).scalar_one(),
        pending_verifications=db.execute(
            select(func.count(ProfessionalVerification.id)).where(
                ProfessionalVerification.status == "PENDING_REVIEW"
            )
        ).scalar_one(),
        total_categories=db.execute(select(func.count(ServiceCategory.id))).scalar_one(),
        total_services=db.execute(select(func.count(Service.id))).scalar_one(),
        total_skills=db.execute(select(func.count(Skill.id))).scalar_one(),
        total_bookings=db.execute(select(func.count(Booking.id))).scalar_one(),
        bookings_by_status={str(k): int(v) for k, v in status_rows},
        open_disputes=db.execute(
            select(func.count(Dispute.id)).where(Dispute.status.in_(("OPEN", "UNDER_REVIEW")))
        ).scalar_one(),
        total_reviews=db.execute(select(func.count(Review.id))).scalar_one(),
        pending_outbox_events=db.execute(
            select(func.count(OutboxEvent.id)).where(OutboxEvent.status == "PENDING")
        ).scalar_one(),
        failed_outbox_events=db.execute(
            select(func.count(OutboxEvent.id)).where(OutboxEvent.status == "FAILED")
        ).scalar_one(),
    )


@router.get("/users", response_model=PageResponse[UserSummary])
def list_users(
    q: str | None = Query(default=None, max_length=120),
    status_filter: str | None = Query(default=None, alias="status"),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    admin: CurrentUser = Depends(require_roles("admin")),
    db: Session = Depends(get_db),
) -> PageResponse[UserSummary]:
    stmt = select(User)
    count_stmt = select(func.count(User.id))
    if status_filter:
        stmt = stmt.where(User.status == status_filter.upper())
        count_stmt = count_stmt.where(User.status == status_filter.upper())
    if q:
        like = f"%{q.strip()}%"
        cond = User.email.ilike(like) | User.full_name.ilike(like)
        stmt = stmt.where(cond)
        count_stmt = count_stmt.where(cond)
    total = db.execute(count_stmt).scalar_one()
    rows = (
        db.execute(
            stmt.order_by(User.created_at.desc()).offset((page - 1) * page_size).limit(page_size)
        )
        .scalars()
        .all()
    )
    return PageResponse.build([to_user_summary(u) for u in rows], total, page, page_size)


@router.patch("/users/{user_id}/status", response_model=UserSummary)
def set_user_status(
    user_id: UUID,
    payload: UserStatusUpdateRequest,
    admin: CurrentUser = Depends(require_roles("admin")),
    db: Session = Depends(get_db),
) -> UserSummary:
    user = db.execute(select(User).where(User.id == user_id)).scalar_one_or_none()
    if user is None:
        raise NotFoundError("User not found.")
    if payload.status == "SUSPENDED" and user.id == admin.id:
        raise ConflictError("Administrators cannot suspend their own account.")
    before_status = user.status
    user.status = payload.status
    if payload.status == "SUSPENDED":
        revoke_all_user_sessions(db, user_id=user.id, actor_id=admin.id, reason="admin_suspended")
        pro = db.execute(
            select(ProfessionalProfile).where(ProfessionalProfile.user_id == user.id)
        ).scalar_one_or_none()
        if pro is not None:
            pro.verification_status = "SUSPENDED"
    record_audit_event(
        db,
        action=f"admin.user_{payload.status.lower()}",
        resource_type="user",
        resource_id=user.id,
        actor_id=admin.id,
        actor_role="admin",
        before_state={"status": before_status},
        after_state={"status": payload.status, "reason": payload.reason},
    )
    db.commit()
    db.refresh(user)
    return to_user_summary(user)


class AdminVerificationOut(ProVerificationResponse):
    professional_name: str | None = None
    professional_email: str | None = None
    city: str | None = None


@router.get("/verifications", response_model=PageResponse[AdminVerificationOut])
def list_verifications(
    status_filter: str | None = Query(default=None, alias="status"),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=50),
    admin: CurrentUser = Depends(require_roles("admin")),
    db: Session = Depends(get_db),
) -> PageResponse[AdminVerificationOut]:
    stmt = (
        select(
            ProfessionalVerification,
            ProfessionalProfile.display_name,
            ProfessionalProfile.city,
            User.email,
        )
        .join(
            ProfessionalProfile,
            ProfessionalProfile.id == ProfessionalVerification.professional_id,
        )
        .join(User, User.id == ProfessionalProfile.user_id)
    )
    count_stmt = select(func.count(ProfessionalVerification.id))
    if status_filter:
        stmt = stmt.where(ProfessionalVerification.status == status_filter.upper())
        count_stmt = count_stmt.where(ProfessionalVerification.status == status_filter.upper())
    total = db.execute(count_stmt).scalar_one()
    rows = db.execute(
        stmt.order_by(ProfessionalVerification.submitted_at.asc())
        .offset((page - 1) * page_size)
        .limit(page_size)
    ).all()
    items = []
    for ver, pname, pcity, pemail in rows:
        base = ProVerificationResponse.model_validate(ver).model_dump()
        base["professional_name"] = pname
        base["professional_email"] = pemail
        base["city"] = pcity
        items.append(AdminVerificationOut(**base))
    return PageResponse.build(items, total, page, page_size)


@router.post("/verifications/{verification_id}/decision", response_model=ProVerificationResponse)
def decide_verification(
    verification_id: UUID,
    payload: VerificationDecisionRequest,
    admin: CurrentUser = Depends(require_roles("admin")),
    db: Session = Depends(get_db),
) -> ProVerificationResponse:
    ver = db.execute(
        select(ProfessionalVerification).where(ProfessionalVerification.id == verification_id)
    ).scalar_one_or_none()
    if ver is None:
        raise NotFoundError("Verification request not found.")
    pro = db.execute(
        select(ProfessionalProfile).where(ProfessionalProfile.id == ver.professional_id)
    ).scalar_one()

    ver.status = payload.decision
    ver.reviewed_at = datetime.now(UTC)
    ver.reviewed_by = admin.id
    ver.decision_notes = payload.decision_notes.strip()

    pro.verification_status = (
        "VERIFIED"
        if payload.decision == "APPROVED"
        else ("REJECTED" if payload.decision == "REJECTED" else "UNVERIFIED")
    )
    create_in_app_notification(
        db,
        user_id=pro.user_id,
        notification_type=f"verification.{payload.decision.lower()}",
        title=f"Verification {payload.decision.lower()}",
        body=payload.decision_notes.strip()
        or f"Your verification status is now {pro.verification_status}.",
        data={"verification_id": str(ver.id)},
    )
    record_audit_event(
        db,
        action=f"admin.verification_{payload.decision.lower()}",
        resource_type="professional_verification",
        resource_id=ver.id,
        actor_id=admin.id,
        actor_role="admin",
        after_state={"decision": payload.decision, "pro_status": pro.verification_status},
    )
    db.commit()
    db.refresh(ver)
    return ProVerificationResponse.model_validate(ver)


@router.get("/bookings", response_model=PageResponse[dict[str, Any]])
def list_all_bookings(
    status_filter: str | None = Query(default=None, alias="status"),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=50),
    admin: CurrentUser = Depends(require_roles("admin")),
    db: Session = Depends(get_db),
) -> PageResponse[dict[str, Any]]:
    stmt = select(Booking)
    count_stmt = select(func.count(Booking.id))
    if status_filter:
        stmt = stmt.where(Booking.status == status_filter.upper())
        count_stmt = count_stmt.where(Booking.status == status_filter.upper())
    total = db.execute(count_stmt).scalar_one()
    rows = (
        db.execute(
            stmt.order_by(Booking.created_at.desc()).offset((page - 1) * page_size).limit(page_size)
        )
        .scalars()
        .all()
    )
    return PageResponse.build([serialize_booking(db, b) for b in rows], total, page, page_size)


@router.get("/reviews", response_model=PageResponse[ReviewOut])
def list_all_reviews(
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=50),
    admin: CurrentUser = Depends(require_roles("admin")),
    db: Session = Depends(get_db),
) -> PageResponse[ReviewOut]:
    total = db.execute(select(func.count(Review.id))).scalar_one()
    rows = (
        db.execute(
            select(Review)
            .order_by(Review.created_at.desc())
            .offset((page - 1) * page_size)
            .limit(page_size)
        )
        .scalars()
        .all()
    )
    return PageResponse.build([ReviewOut.model_validate(r) for r in rows], total, page, page_size)


@router.get("/audit-logs", response_model=PageResponse[AuditLogOut])
def list_audit_logs(
    action: str | None = Query(default=None, max_length=100),
    resource_type: str | None = Query(default=None, max_length=64),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=30, ge=1, le=100),
    admin: CurrentUser = Depends(require_roles("admin")),
    db: Session = Depends(get_db),
) -> PageResponse[AuditLogOut]:
    stmt = select(AuditLog)
    count_stmt = select(func.count(AuditLog.id))
    if action:
        stmt = stmt.where(AuditLog.action.ilike(f"%{action.strip()}%"))
        count_stmt = count_stmt.where(AuditLog.action.ilike(f"%{action.strip()}%"))
    if resource_type:
        stmt = stmt.where(AuditLog.resource_type == resource_type.strip())
        count_stmt = count_stmt.where(AuditLog.resource_type == resource_type.strip())
    total = db.execute(count_stmt).scalar_one()
    rows = (
        db.execute(
            stmt.order_by(AuditLog.created_at.desc())
            .offset((page - 1) * page_size)
            .limit(page_size)
        )
        .scalars()
        .all()
    )
    return PageResponse.build(
        [
            AuditLogOut(
                id=r.id,
                actor_id=r.actor_id,
                actor_role=r.actor_role,
                action=r.action,
                resource_type=r.resource_type,
                resource_id=r.resource_id,
                ip_address=str(r.ip_address) if r.ip_address else None,
                request_id=r.request_id,
                before_state=r.before_state,
                after_state=r.after_state,
                created_at=r.created_at,
            )
            for r in rows
        ],
        total,
        page,
        page_size,
    )


@router.get("/settings", response_model=list[SettingOut])
def list_settings(
    admin: CurrentUser = Depends(require_roles("admin")),
    db: Session = Depends(get_db),
) -> list[SettingOut]:
    rows = db.execute(select(SystemSetting).order_by(SystemSetting.key)).scalars().all()
    return [SettingOut.model_validate(r) for r in rows]


@router.put("/settings/{key}", response_model=SettingOut)
def upsert_setting(
    key: str,
    payload: SettingUpdateRequest,
    admin: CurrentUser = Depends(require_roles("admin")),
    db: Session = Depends(get_db),
) -> SettingOut:
    row = db.execute(select(SystemSetting).where(SystemSetting.key == key)).scalar_one_or_none()
    before = row.value if row else None
    if row is None:
        row = SystemSetting(
            key=key,
            value=payload.value,
            description=payload.description,
            updated_by=admin.id,
        )
        db.add(row)
    else:
        row.value = payload.value
        if payload.description:
            row.description = payload.description
        row.updated_by = admin.id
    record_audit_event(
        db,
        action="admin.setting_updated",
        resource_type="system_setting",
        resource_id=key,
        actor_id=admin.id,
        actor_role="admin",
        before_state={"value": before} if before is not None else None,
        after_state={"value": payload.value},
    )
    db.commit()
    db.refresh(row)
    get_redis().cache_delete("settings", key)
    return SettingOut.model_validate(row)
