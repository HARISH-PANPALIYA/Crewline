from datetime import UTC, datetime
from typing import Literal
from uuid import UUID

from apps.api.src.core.errors import ForbiddenError, NotFoundError
from apps.api.src.core.pagination import PageResponse
from apps.api.src.infrastructure.db import get_db
from apps.api.src.modules.audit.service import record_audit_event
from apps.api.src.modules.bookings.models import Booking
from apps.api.src.modules.bookings.service import transition_booking
from apps.api.src.modules.disputes.models import Dispute
from apps.api.src.modules.identity.dependencies import CurrentUser, get_current_user, require_roles
from apps.api.src.modules.professionals.models import ProfessionalProfile
from fastapi import APIRouter, Depends, Query, status
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import func, select
from sqlalchemy.orm import Session

router = APIRouter(prefix="/disputes", tags=["Disputes"])


class DisputeCreateRequest(BaseModel):
    booking_id: UUID
    reason_code: str = Field(min_length=2, max_length=48)
    description: str = Field(min_length=10, max_length=2000)


class DisputeResolveRequest(BaseModel):
    status: Literal["UNDER_REVIEW", "RESOLVED", "CLOSED"]
    resolution_notes: str = Field(min_length=3, max_length=2000)
    booking_outcome: Literal["COMPLETED", "CANCELLED"] | None = None


class DisputeOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: UUID
    booking_id: UUID
    opened_by: UUID
    reason_code: str
    description: str
    status: str
    resolution_notes: str | None
    resolved_by: UUID | None
    resolved_at: datetime | None
    created_at: datetime


@router.post("", response_model=DisputeOut, status_code=status.HTTP_201_CREATED)
def open_dispute(
    payload: DisputeCreateRequest,
    user: CurrentUser = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> DisputeOut:
    booking = db.execute(
        select(Booking).where(Booking.id == payload.booking_id)
    ).scalar_one_or_none()
    if booking is None:
        raise NotFoundError("Booking not found.")
    pro_id = db.execute(
        select(ProfessionalProfile.id).where(ProfessionalProfile.user_id == user.id)
    ).scalar_one_or_none()
    is_party = booking.customer_id == user.id or (
        pro_id is not None and booking.professional_id == pro_id
    )
    if not (is_party or user.is_admin):
        raise ForbiddenError("Only participants of this booking may open a dispute.")

    if booking.status in ("ACCEPTED", "IN_PROGRESS", "COMPLETED"):
        transition_booking(
            db,
            booking_id=booking.id,
            user=user,
            target_status="DISPUTED",
            reason=f"Dispute opened: {payload.reason_code}",
        )

    dispute = Dispute(
        booking_id=booking.id,
        opened_by=user.id,
        reason_code=payload.reason_code.strip().upper(),
        description=payload.description.strip(),
        status="OPEN",
    )
    db.add(dispute)
    db.flush()
    record_audit_event(
        db,
        action="dispute.opened",
        resource_type="dispute",
        resource_id=dispute.id,
        actor_id=user.id,
        actor_role=user.primary_role,
        after_state={"booking_id": str(booking.id), "reason_code": dispute.reason_code},
    )
    db.commit()
    db.refresh(dispute)
    return DisputeOut.model_validate(dispute)


@router.get("/my", response_model=list[DisputeOut])
def list_my_disputes(
    user: CurrentUser = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list[DisputeOut]:
    rows = (
        db.execute(
            select(Dispute).where(Dispute.opened_by == user.id).order_by(Dispute.created_at.desc())
        )
        .scalars()
        .all()
    )
    return [DisputeOut.model_validate(r) for r in rows]


@router.get("", response_model=PageResponse[DisputeOut])
def list_all_disputes(
    status_filter: str | None = Query(default=None, alias="status"),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=50),
    admin: CurrentUser = Depends(require_roles("admin")),
    db: Session = Depends(get_db),
) -> PageResponse[DisputeOut]:
    stmt = select(Dispute)
    count_stmt = select(func.count(Dispute.id))
    if status_filter:
        stmt = stmt.where(Dispute.status == status_filter.upper())
        count_stmt = count_stmt.where(Dispute.status == status_filter.upper())
    total = db.execute(count_stmt).scalar_one()
    rows = (
        db.execute(
            stmt.order_by(Dispute.created_at.desc()).offset((page - 1) * page_size).limit(page_size)
        )
        .scalars()
        .all()
    )
    return PageResponse.build([DisputeOut.model_validate(r) for r in rows], total, page, page_size)


@router.post("/{dispute_id}/resolve", response_model=DisputeOut)
def resolve_dispute(
    dispute_id: UUID,
    payload: DisputeResolveRequest,
    admin: CurrentUser = Depends(require_roles("admin")),
    db: Session = Depends(get_db),
) -> DisputeOut:
    dispute = db.execute(select(Dispute).where(Dispute.id == dispute_id)).scalar_one_or_none()
    if dispute is None:
        raise NotFoundError("Dispute not found.")
    dispute.status = payload.status
    dispute.resolution_notes = payload.resolution_notes.strip()
    if payload.status in ("RESOLVED", "CLOSED"):
        dispute.resolved_by = admin.id
        dispute.resolved_at = datetime.now(UTC)

    record_audit_event(
        db,
        action="dispute.updated",
        resource_type="dispute",
        resource_id=dispute.id,
        actor_id=admin.id,
        actor_role="admin",
        after_state={"status": dispute.status, "booking_outcome": payload.booking_outcome},
    )
    db.commit()
    if payload.booking_outcome is not None:
        booking = db.execute(select(Booking).where(Booking.id == dispute.booking_id)).scalar_one()
        if booking.status == "DISPUTED":
            transition_booking(
                db,
                booking_id=booking.id,
                user=admin,
                target_status=payload.booking_outcome,
                reason=f"Resolved via dispute {dispute.id}",
            )
    db.refresh(dispute)
    return DisputeOut.model_validate(dispute)
