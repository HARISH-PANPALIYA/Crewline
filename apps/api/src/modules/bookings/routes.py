from datetime import datetime
from typing import Any
from uuid import UUID

from apps.api.src.core.pagination import PageResponse
from apps.api.src.infrastructure.db import get_db
from apps.api.src.modules.bookings.models import Booking, BookingAssignment
from apps.api.src.modules.bookings.service import (
    accept_booking_offer,
    create_booking,
    get_booking_detail,
    reject_booking_offer,
    serialize_booking,
    transition_booking,
)
from apps.api.src.modules.identity.dependencies import CurrentUser, get_current_user, require_roles
from apps.api.src.modules.professionals.models import ProfessionalProfile
from fastapi import APIRouter, Depends, Header, Query, status
from pydantic import BaseModel, Field
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

router = APIRouter(prefix="/bookings", tags=["Bookings"])


class BookingCreateRequest(BaseModel):
    service_id: UUID
    lat: float = Field(ge=-90, le=90)
    lng: float = Field(ge=-180, le=180)
    address_line1: str = Field(min_length=3, max_length=200)
    address_line2: str = Field(default="", max_length=200)
    city: str = Field(min_length=2, max_length=120)
    postal_code: str = Field(default="", max_length=24)
    country_code: str = Field(default="", max_length=2)
    scheduled_start: datetime | None = None
    scheduled_end: datetime | None = None
    description: str = Field(default="", max_length=3000)
    preferred_professional_id: UUID | None = None
    radius_km: float = Field(default=25.0, gt=0, le=200)


class BookingReasonRequest(BaseModel):
    reason: str | None = Field(default=None, max_length=500)


@router.post("", response_model=dict[str, Any], status_code=status.HTTP_201_CREATED)
def create_booking_endpoint(
    payload: BookingCreateRequest,
    idempotency_key: str | None = Header(default=None, alias="Idempotency-Key", max_length=128),
    user: CurrentUser = Depends(require_roles("customer", "admin")),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    return create_booking(
        db,
        customer=user,
        service_id=payload.service_id,
        lat=payload.lat,
        lng=payload.lng,
        address_line1=payload.address_line1,
        address_line2=payload.address_line2,
        city=payload.city,
        postal_code=payload.postal_code,
        country_code=payload.country_code,
        scheduled_start=payload.scheduled_start,
        scheduled_end=payload.scheduled_end,
        description=payload.description,
        preferred_professional_id=payload.preferred_professional_id,
        radius_km=payload.radius_km,
        idempotency_key=idempotency_key,
    )


@router.get("/my", response_model=PageResponse[dict[str, Any]])
def list_my_bookings(
    status_filter: str | None = Query(default=None, alias="status"),
    role_scope: str = Query(default="customer", pattern=r"^(customer|professional)$"),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=50),
    user: CurrentUser = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> PageResponse[dict[str, Any]]:
    if role_scope == "professional":
        pro_id = db.execute(
            select(ProfessionalProfile.id).where(ProfessionalProfile.user_id == user.id)
        ).scalar_one_or_none()
        if pro_id is None:
            return PageResponse.build([], 0, page, page_size)
        offered_ids_sq = select(BookingAssignment.booking_id).where(
            BookingAssignment.professional_id == pro_id,
            BookingAssignment.status == "OFFERED",
        )
        cond = or_(Booking.professional_id == pro_id, Booking.id.in_(offered_ids_sq))
    else:
        cond = Booking.customer_id == user.id

    stmt = select(Booking).where(cond)
    count_stmt = select(func.count(Booking.id)).where(cond)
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


@router.get("/{booking_id}", response_model=dict[str, Any])
def get_booking(
    booking_id: UUID,
    user: CurrentUser = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    return get_booking_detail(db, booking_id=booking_id, user=user)


@router.post("/{booking_id}/accept", response_model=dict[str, Any])
def accept_booking(
    booking_id: UUID,
    user: CurrentUser = Depends(require_roles("professional")),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    return accept_booking_offer(db, booking_id=booking_id, pro_user=user)


@router.post("/{booking_id}/reject", response_model=dict[str, Any])
def reject_booking(
    booking_id: UUID,
    payload: BookingReasonRequest = BookingReasonRequest(),
    user: CurrentUser = Depends(require_roles("professional")),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    return reject_booking_offer(db, booking_id=booking_id, pro_user=user, reason=payload.reason)


@router.post("/{booking_id}/start", response_model=dict[str, Any])
def start_booking(
    booking_id: UUID,
    payload: BookingReasonRequest = BookingReasonRequest(),
    user: CurrentUser = Depends(require_roles("professional", "admin")),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    return transition_booking(
        db, booking_id=booking_id, user=user, target_status="IN_PROGRESS", reason=payload.reason
    )


@router.post("/{booking_id}/complete", response_model=dict[str, Any])
def complete_booking(
    booking_id: UUID,
    payload: BookingReasonRequest = BookingReasonRequest(),
    user: CurrentUser = Depends(require_roles("professional", "admin")),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    return transition_booking(
        db, booking_id=booking_id, user=user, target_status="COMPLETED", reason=payload.reason
    )


@router.post("/{booking_id}/cancel", response_model=dict[str, Any])
def cancel_booking(
    booking_id: UUID,
    payload: BookingReasonRequest = BookingReasonRequest(),
    user: CurrentUser = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    return transition_booking(
        db, booking_id=booking_id, user=user, target_status="CANCELLED", reason=payload.reason
    )
