from datetime import UTC, datetime
from decimal import Decimal
from uuid import UUID

from apps.api.src.core.errors import ConflictError, ForbiddenError, NotFoundError
from apps.api.src.core.pagination import PageResponse
from apps.api.src.infrastructure.db import get_db
from apps.api.src.modules.audit.service import record_audit_event
from apps.api.src.modules.bookings.models import Booking
from apps.api.src.modules.identity.dependencies import CurrentUser, require_roles
from apps.api.src.modules.professionals.models import ProfessionalProfile
from apps.api.src.modules.reviews.models import Review, ReviewResponse
from fastapi import APIRouter, Depends, Query, status
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import func, select
from sqlalchemy.orm import Session

router = APIRouter(prefix="/reviews", tags=["Reviews & Ratings"])


class ReviewCreateRequest(BaseModel):
    booking_id: UUID
    rating: int = Field(ge=1, le=5)
    comment: str | None = Field(default=None, max_length=2000)


class ReviewReplyRequest(BaseModel):
    response_text: str = Field(min_length=2, max_length=1500)


class ModerationRequest(BaseModel):
    hidden: bool
    reason: str = Field(min_length=3, max_length=500)


class ReviewReplyOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: UUID
    professional_id: UUID
    response_text: str
    created_at: datetime


class ReviewOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: UUID
    booking_id: UUID
    customer_id: UUID
    professional_id: UUID
    rating: int
    comment: str | None
    hidden_at: datetime | None
    created_at: datetime
    response: ReviewReplyOut | None = None


def _recompute_pro_rating(db: Session, professional_id: UUID) -> None:
    avg_val, cnt = db.execute(
        select(func.avg(Review.rating), func.count(Review.id)).where(
            Review.professional_id == professional_id,
            Review.hidden_at.is_(None),
        )
    ).one()
    pro = db.execute(
        select(ProfessionalProfile).where(ProfessionalProfile.id == professional_id)
    ).scalar_one()
    pro.average_rating = (
        Decimal(str(round(float(avg_val), 2))) if avg_val is not None else Decimal("0.00")
    )
    pro.review_count = int(cnt or 0)


@router.post("", response_model=ReviewOut, status_code=status.HTTP_201_CREATED)
def create_review(
    payload: ReviewCreateRequest,
    user: CurrentUser = Depends(require_roles("customer")),
    db: Session = Depends(get_db),
) -> ReviewOut:
    booking = db.execute(
        select(Booking).where(Booking.id == payload.booking_id)
    ).scalar_one_or_none()
    if booking is None:
        raise NotFoundError("Booking not found.")
    if booking.customer_id != user.id:
        raise ForbiddenError("You can only review your own bookings.")
    if booking.status != "COMPLETED" or booking.professional_id is None:
        raise ConflictError("Reviews can only be submitted for completed bookings.")
    existing = db.execute(
        select(Review).where(Review.booking_id == booking.id)
    ).scalar_one_or_none()
    if existing is not None:
        raise ConflictError("A review has already been submitted for this booking.")

    review = Review(
        booking_id=booking.id,
        customer_id=user.id,
        professional_id=booking.professional_id,
        rating=payload.rating,
        comment=payload.comment.strip() if payload.comment else None,
    )
    db.add(review)
    db.flush()
    _recompute_pro_rating(db, booking.professional_id)
    record_audit_event(
        db,
        action="review.created",
        resource_type="review",
        resource_id=review.id,
        actor_id=user.id,
        actor_role="customer",
        after_state={"rating": review.rating, "booking_id": str(booking.id)},
    )
    db.commit()
    db.refresh(review)
    return ReviewOut.model_validate(review)


@router.get("/professionals/{professional_id}", response_model=PageResponse[ReviewOut])
def list_professional_reviews(
    professional_id: UUID,
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=50),
    db: Session = Depends(get_db),
) -> PageResponse[ReviewOut]:
    stmt = select(Review).where(
        Review.professional_id == professional_id, Review.hidden_at.is_(None)
    )
    count_stmt = select(func.count(Review.id)).where(
        Review.professional_id == professional_id, Review.hidden_at.is_(None)
    )
    total = db.execute(count_stmt).scalar_one()
    rows = (
        db.execute(
            stmt.order_by(Review.created_at.desc()).offset((page - 1) * page_size).limit(page_size)
        )
        .scalars()
        .all()
    )
    return PageResponse.build([ReviewOut.model_validate(r) for r in rows], total, page, page_size)


@router.post("/{review_id}/response", response_model=ReviewOut)
def respond_to_review(
    review_id: UUID,
    payload: ReviewReplyRequest,
    user: CurrentUser = Depends(require_roles("professional")),
    db: Session = Depends(get_db),
) -> ReviewOut:
    pro = db.execute(
        select(ProfessionalProfile).where(ProfessionalProfile.user_id == user.id)
    ).scalar_one_or_none()
    if pro is None:
        raise ForbiddenError("Professional profile required.")
    review = db.execute(select(Review).where(Review.id == review_id)).scalar_one_or_none()
    if review is None:
        raise NotFoundError("Review not found.")
    if review.professional_id != pro.id:
        raise ForbiddenError("You can only respond to reviews on your own profile.")
    if review.response is not None:
        raise ConflictError("You have already responded to this review.")
    db.add(
        ReviewResponse(
            review_id=review.id,
            professional_id=pro.id,
            response_text=payload.response_text.strip(),
        )
    )
    db.commit()
    db.refresh(review)
    return ReviewOut.model_validate(review)


@router.post("/{review_id}/moderate", response_model=ReviewOut)
def moderate_review(
    review_id: UUID,
    payload: ModerationRequest,
    admin: CurrentUser = Depends(require_roles("admin")),
    db: Session = Depends(get_db),
) -> ReviewOut:
    review = db.execute(select(Review).where(Review.id == review_id)).scalar_one_or_none()
    if review is None:
        raise NotFoundError("Review not found.")
    review.hidden_at = datetime.now(UTC) if payload.hidden else None
    review.hidden_by = admin.id if payload.hidden else None
    review.moderation_reason = payload.reason.strip()
    db.flush()
    _recompute_pro_rating(db, review.professional_id)
    record_audit_event(
        db,
        action="review.moderated",
        resource_type="review",
        resource_id=review.id,
        actor_id=admin.id,
        actor_role="admin",
        after_state={"hidden": payload.hidden, "reason": payload.reason},
    )
    db.commit()
    db.refresh(review)
    return ReviewOut.model_validate(review)
