from dataclasses import dataclass
from datetime import datetime
from typing import Any
from uuid import UUID

from apps.api.src.core.errors import NotFoundError
from apps.api.src.infrastructure.redis_client import get_redis
from apps.api.src.modules.admin.models import SystemSetting
from apps.api.src.modules.availability.routes import is_professional_available
from apps.api.src.modules.bookings.models import Booking
from apps.api.src.modules.catalog.models import Service
from apps.api.src.modules.professionals.models import ProfessionalProfile
from sqlalchemy import select, text
from sqlalchemy.orm import Session

DEFAULT_MATCHING_WEIGHTS: dict[str, float] = {
    "skill": 0.30,
    "distance": 0.25,
    "availability": 0.15,
    "rating": 0.15,
    "experience": 0.10,
    "verification": 0.05,
}


def load_matching_weights(db: Session) -> dict[str, float]:
    cached = get_redis().cache_get("settings", "matching_weights")
    if isinstance(cached, dict):
        return {k: float(cached.get(k, v)) for k, v in DEFAULT_MATCHING_WEIGHTS.items()}

    row = db.execute(
        select(SystemSetting).where(SystemSetting.key == "matching_weights")
    ).scalar_one_or_none()
    if row is not None and isinstance(row.value, dict):
        weights = {k: float(row.value.get(k, v)) for k, v in DEFAULT_MATCHING_WEIGHTS.items()}
    else:
        weights = dict(DEFAULT_MATCHING_WEIGHTS)

    total = sum(max(0.0, v) for v in weights.values())
    if total <= 0:
        weights = dict(DEFAULT_MATCHING_WEIGHTS)
    else:
        weights = {k: max(0.0, v) / total for k, v in weights.items()}

    get_redis().cache_set("settings", "matching_weights", weights, ttl_seconds=60)
    return weights


@dataclass(frozen=True)
class ScoreBreakdown:
    skill: float
    distance: float
    availability: float
    rating: float
    experience: float
    verification: float
    total_score: float


def compute_normalized_score(
    *,
    weights: dict[str, float],
    matched_skill_count: int,
    requested_skill_count: int,
    distance_meters: float | None,
    max_radius_meters: float,
    available_fit: bool,
    average_rating: float,
    review_count: int,
    years_experience: int,
    is_verified: bool,
) -> ScoreBreakdown:
    if requested_skill_count > 0:
        skill_score = min(1.0, matched_skill_count / requested_skill_count)
    else:
        skill_score = 1.0

    if distance_meters is None:
        distance_score = 0.0
    else:
        denom = max(1.0, max_radius_meters)
        distance_score = max(0.0, min(1.0, 1.0 - (distance_meters / denom)))

    avail_score = 1.0 if available_fit else 0.0

    # Bayesian-smoothed rating toward neutral prior 3.5 with pseudo-count m=3
    m = 3.0
    prior = 3.5
    smoothed_rating = ((review_count * average_rating) + (m * prior)) / (review_count + m)
    rating_score = max(0.0, min(1.0, smoothed_rating / 5.0))

    experience_score = max(0.0, min(1.0, years_experience / 10.0))
    verification_score = 1.0 if is_verified else 0.0

    raw_total = (
        weights["skill"] * skill_score
        + weights["distance"] * distance_score
        + weights["availability"] * avail_score
        + weights["rating"] * rating_score
        + weights["experience"] * experience_score
        + weights["verification"] * verification_score
    )
    return ScoreBreakdown(
        skill=round(skill_score, 4),
        distance=round(distance_score, 4),
        availability=round(avail_score, 4),
        rating=round(rating_score, 4),
        experience=round(experience_score, 4),
        verification=round(verification_score, 4),
        total_score=round(raw_total * 100.0, 2),
    )


def _has_booking_conflict(
    db: Session, professional_id: UUID, start: datetime, end: datetime
) -> bool:
    conflict = db.execute(
        select(Booking.id).where(
            Booking.professional_id == professional_id,
            Booking.status.in_(("ACCEPTED", "IN_PROGRESS")),
            Booking.scheduled_start.is_not(None),
            Booking.scheduled_end.is_not(None),
            Booking.scheduled_start < end,
            Booking.scheduled_end > start,
        )
    ).first()
    return conflict is not None


def search_matching_professionals(
    db: Session,
    *,
    service_id: UUID,
    lat: float,
    lng: float,
    radius_km: float = 25.0,
    skill_ids: list[UUID] | None = None,
    requested_start: datetime | None = None,
    requested_end: datetime | None = None,
    verified_only: bool | None = None,
    require_availability: bool = False,
    page: int = 1,
    page_size: int = 20,
) -> tuple[list[dict[str, Any]], int, dict[str, float]]:
    service = db.execute(
        select(Service).where(Service.id == service_id, Service.is_active.is_(True))
    ).scalar_one_or_none()
    if service is None:
        raise NotFoundError("Service not found or inactive.")

    must_be_verified = service.requires_verification if verified_only is None else verified_only
    max_radius_m = max(100.0, min(200000.0, radius_km * 1000.0))
    weights = load_matching_weights(db)

    # Parameterized PostGIS candidate query:
    # Matches active users, active offered service, accepting bookings, within requested radius
    # AND covered by at least one active service area (RADIUS or POLYGON).
    sql = text(
        """
        WITH query_pt AS (
            SELECT ST_SetSRID(ST_MakePoint(:lng, :lat), 4326)::geography AS geom
        ),
        covered AS (
            SELECT
                sa.professional_id,
                MIN(
                    CASE
                        WHEN sa.area_type = 'RADIUS' THEN ST_Distance(sa.center_point, qp.geom)
                        ELSE ST_Distance(sa.boundary, qp.geom)
                    END
                ) AS area_distance_m
            FROM service_areas sa
            CROSS JOIN query_pt qp
            WHERE sa.is_active = TRUE
              AND (
                  (sa.area_type = 'RADIUS'
                   AND ST_DWithin(sa.center_point, qp.geom, sa.radius_meters)
                   AND ST_DWithin(sa.center_point, qp.geom, :max_radius_m))
                  OR (sa.area_type = 'POLYGON'
                      AND ST_Covers(sa.boundary, qp.geom))
              )
            GROUP BY sa.professional_id
        )
        SELECT
            pp.id AS professional_id,
            pp.display_name,
            pp.headline,
            pp.city,
            pp.region,
            pp.country_code,
            pp.years_experience,
            pp.verification_status,
            pp.average_rating,
            pp.review_count,
            pp.completed_booking_count,
            ps.pricing_model,
            ps.base_rate_minor,
            ps.currency_code,
            COALESCE(
                CASE WHEN pp.base_location IS NOT NULL
                     THEN ST_Distance(pp.base_location, qp.geom)
                     ELSE c.area_distance_m
                END,
                c.area_distance_m
            ) AS distance_meters
        FROM professional_profiles pp
        JOIN users u ON u.id = pp.user_id
        JOIN professional_services ps ON ps.professional_id = pp.id
        JOIN covered c ON c.professional_id = pp.id
        CROSS JOIN query_pt qp
        WHERE u.status = 'ACTIVE'
          AND ps.service_id = :service_id
          AND ps.is_active = TRUE
          AND pp.is_accepting_bookings = TRUE
          AND pp.verification_status <> 'SUSPENDED'
          AND (:must_be_verified = FALSE OR pp.verification_status = 'VERIFIED')
        """
    )

    rows = (
        db.execute(
            sql,
            {
                "lng": lng,
                "lat": lat,
                "max_radius_m": max_radius_m,
                "service_id": service_id,
                "must_be_verified": must_be_verified,
            },
        )
        .mappings()
        .all()
    )

    requested_skills = set(skill_ids or [])
    scored: list[dict[str, Any]] = []

    for r in rows:
        pro_id: UUID = r["professional_id"]
        # Optional distance ceiling against actual base_location too
        dist_m = float(r["distance_meters"]) if r["distance_meters"] is not None else None
        if dist_m is not None and dist_m > max_radius_m:
            continue

        pro = db.execute(
            select(ProfessionalProfile).where(ProfessionalProfile.id == pro_id)
        ).scalar_one()
        pro_skill_ids = {ps.skill_id for ps in pro.skills}
        matched_skills = (
            len(requested_skills.intersection(pro_skill_ids)) if requested_skills else 0
        )

        if requested_start is not None and requested_end is not None:
            has_conflict = _has_booking_conflict(db, pro_id, requested_start, requested_end)
            sched_ok = (not has_conflict) and is_professional_available(
                db, pro_id, requested_start, requested_end
            )
            if require_availability and not sched_ok:
                continue
        else:
            sched_ok = True

        breakdown = compute_normalized_score(
            weights=weights,
            matched_skill_count=matched_skills,
            requested_skill_count=len(requested_skills),
            distance_meters=dist_m,
            max_radius_meters=max_radius_m,
            available_fit=sched_ok,
            average_rating=float(r["average_rating"]),
            review_count=int(r["review_count"]),
            years_experience=int(r["years_experience"]),
            is_verified=(r["verification_status"] == "VERIFIED"),
        )
        # Round distance to nearest 100m for privacy
        approx_distance_m = int(round(dist_m / 100.0) * 100) if dist_m is not None else None
        scored.append(
            {
                "professional_id": pro_id,
                "display_name": r["display_name"],
                "headline": r["headline"],
                "city": r["city"],
                "region": r["region"],
                "country_code": r["country_code"],
                "years_experience": int(r["years_experience"]),
                "verification_status": r["verification_status"],
                "average_rating": float(r["average_rating"]),
                "review_count": int(r["review_count"]),
                "completed_booking_count": int(r["completed_booking_count"]),
                "pricing_model": r["pricing_model"],
                "base_rate_minor": r["base_rate_minor"],
                "currency_code": r["currency_code"],
                "distance_meters": approx_distance_m,
                "distance_km": round(approx_distance_m / 1000.0, 1)
                if approx_distance_m is not None
                else None,
                "matched_skill_count": matched_skills,
                "requested_skill_count": len(requested_skills),
                "available_for_window": sched_ok,
                "match_score": breakdown.total_score,
                "score_breakdown": {
                    "skill": breakdown.skill,
                    "distance": breakdown.distance,
                    "availability": breakdown.availability,
                    "rating": breakdown.rating,
                    "experience": breakdown.experience,
                    "verification": breakdown.verification,
                },
            }
        )

    # Deterministic tie-breaking: score DESC, distance ASC, completed bookings DESC, UUID ASC
    scored.sort(
        key=lambda item: (
            -item["match_score"],
            item["distance_meters"] if item["distance_meters"] is not None else 10**9,
            -item["completed_booking_count"],
            str(item["professional_id"]),
        )
    )
    total = len(scored)
    start = (page - 1) * page_size
    return scored[start : start + page_size], total, weights
