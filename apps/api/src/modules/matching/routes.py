from datetime import datetime
from uuid import UUID

from apps.api.src.core.errors import ValidationAppError
from apps.api.src.infrastructure.db import get_db
from apps.api.src.modules.matching.service import search_matching_professionals
from fastapi import APIRouter, Depends, Query
from pydantic import BaseModel
from sqlalchemy.orm import Session

router = APIRouter(prefix="/matching", tags=["Discovery & Matching"])


class MatchResultItem(BaseModel):
    professional_id: UUID
    display_name: str
    headline: str
    city: str
    region: str
    country_code: str
    years_experience: int
    verification_status: str
    average_rating: float
    review_count: int
    completed_booking_count: int
    pricing_model: str
    base_rate_minor: int | None
    currency_code: str | None
    matched_service_id: UUID | None = None
    matched_service_name: str | None = None
    matched_services: list[str] = []
    distance_meters: int | None
    distance_km: float | None
    matched_skill_count: int
    requested_skill_count: int
    available_for_window: bool
    match_score: float
    score_breakdown: dict[str, float]


class MatchSearchResponse(BaseModel):
    items: list[MatchResultItem]
    total: int
    page: int
    page_size: int
    total_pages: int
    weights_used: dict[str, float]


@router.get("/search", response_model=MatchSearchResponse)
def search_matches(
    lat: float = Query(..., ge=-90, le=90),
    lng: float = Query(..., ge=-180, le=180),
    service_id: UUID | None = Query(default=None),
    category_id: UUID | None = Query(default=None),
    q: str | None = Query(default=None, max_length=200),
    radius_km: float = Query(default=25.0, gt=0, le=200),
    skill_ids: list[UUID] | None = Query(default=None),
    requested_start: datetime | None = Query(default=None),
    requested_end: datetime | None = Query(default=None),
    verified_only: bool | None = Query(default=None),
    require_availability: bool = Query(default=False),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=50),
    db: Session = Depends(get_db),
) -> MatchSearchResponse:
    if (requested_start is None) != (requested_end is None):
        raise ValidationAppError("Provide both requested_start and requested_end, or neither.")
    if requested_start and requested_end and requested_end <= requested_start:
        raise ValidationAppError("requested_end must be after requested_start.")

    items, total, weights = search_matching_professionals(
        db,
        service_id=service_id,
        category_id=category_id,
        query_text=q,
        lat=lat,
        lng=lng,
        radius_km=radius_km,
        skill_ids=skill_ids,
        requested_start=requested_start,
        requested_end=requested_end,
        verified_only=verified_only,
        require_availability=require_availability,
        page=page,
        page_size=page_size,
    )
    total_pages = max(1, (total + page_size - 1) // page_size) if total > 0 else 0
    return MatchSearchResponse(
        items=[MatchResultItem.model_validate(i) for i in items],
        total=total,
        page=page,
        page_size=page_size,
        total_pages=total_pages,
        weights_used=weights,
    )
