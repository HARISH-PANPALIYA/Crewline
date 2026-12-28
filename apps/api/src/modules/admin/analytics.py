"""Real-time PostgreSQL analytics & CSV export endpoints for the Admin Console.

Zero fabricated figures: every count, rate, series point, and earnings total is
queried directly from live database records.
"""

import csv
import io
from datetime import UTC, datetime, timedelta
from typing import Literal
from uuid import UUID

from apps.api.src.core.config import get_settings
from apps.api.src.infrastructure.db import get_db
from apps.api.src.modules.bookings.models import Booking
from apps.api.src.modules.catalog.models import Service, ServiceCategory, Skill
from apps.api.src.modules.disputes.models import Dispute
from apps.api.src.modules.identity.dependencies import CurrentUser, require_roles
from apps.api.src.modules.identity.models import User
from apps.api.src.modules.notifications.models import OutboxEvent
from apps.api.src.modules.payments.models import PaymentRecord, Refund
from apps.api.src.modules.professionals.models import (
    ProfessionalProfile,
    ProfessionalService,
    ProfessionalVerification,
)
from apps.api.src.modules.professionals.routes import ProDocumentResponse
from apps.api.src.modules.reviews.models import Review
from fastapi import APIRouter, Depends, Query
from fastapi.responses import StreamingResponse
from pydantic import BaseModel
from sqlalchemy import case, distinct, func, select
from sqlalchemy.orm import Session

analytics_router = APIRouter(prefix="/admin", tags=["Administration"])


def _csv_safe(value: object) -> object:
    """Prevent spreadsheet formula injection on string cells."""
    if isinstance(value, str) and value and value[0] in ("=", "+", "-", "@", "\t", "\r"):
        return f"'{value}"
    return value


class AnalyticsSummary(BaseModel):
    window_days: int
    currency_code: str
    payments_enabled: bool
    total_users: int
    active_users: int
    suspended_users: int
    new_users_in_window: int
    total_professionals: int
    verified_professionals: int
    pending_professionals: int
    unverified_professionals: int
    rejected_professionals: int
    accepting_professionals: int
    pending_verifications: int
    approved_verifications: int
    rejected_verifications: int
    total_categories: int
    total_services: int
    total_skills: int
    total_bookings: int
    completed_bookings: int
    cancelled_bookings: int
    active_bookings: int
    pending_bookings: int
    rejected_bookings: int
    expired_bookings: int
    disputed_bookings: int
    cancellation_rate_pct: float
    completion_rate_pct: float
    open_disputes: int
    total_disputes: int
    total_reviews: int
    average_platform_rating: float
    total_worker_earnings_minor: int
    total_gross_captured_minor: int
    total_platform_fee_minor: int
    total_refunded_minor: int
    total_completed_quoted_minor: int
    total_cancelled_quoted_minor: int
    pending_outbox_events: int
    failed_outbox_events: int


class CategoryBreakdown(BaseModel):
    category_id: UUID
    category_name: str
    service_count: int
    total_workers: int
    verified_workers: int
    total_bookings: int
    completed_bookings: int
    cancelled_bookings: int
    quoted_value_minor: int
    captured_earnings_minor: int


class ServiceBreakdown(BaseModel):
    service_id: UUID
    service_name: str
    category_name: str
    worker_count: int
    total_bookings: int
    completed_bookings: int
    cancelled_bookings: int
    quoted_value_minor: int


class WorkerPerformanceRow(BaseModel):
    professional_id: UUID
    user_id: UUID
    display_name: str
    email: str
    city: str
    verification_status: str
    is_accepting_bookings: bool
    service_count: int
    primary_categories: list[str]
    total_bookings: int
    completed_bookings: int
    cancelled_bookings: int
    active_bookings: int
    cancellation_rate_pct: float
    average_rating: float
    review_count: int
    completed_quoted_minor: int
    captured_gross_minor: int
    captured_fee_minor: int
    captured_net_earnings_minor: int
    currency_code: str
    joined_at: datetime


class TimeseriesPoint(BaseModel):
    bucket_date: str
    bookings_created: int
    bookings_completed: int
    bookings_cancelled: int
    new_users: int
    new_workers: int
    captured_earnings_minor: int
    completed_quoted_minor: int


class PendingVerificationItem(BaseModel):
    id: UUID
    professional_id: UUID
    professional_name: str
    professional_email: str
    city: str
    status: str
    submitted_at: datetime
    documents: list[ProDocumentResponse]


class AdminAnalyticsResponse(BaseModel):
    summary: AnalyticsSummary
    bookings_by_status: dict[str, int]
    workers_by_category: list[CategoryBreakdown]
    top_services: list[ServiceBreakdown]
    worker_performance: list[WorkerPerformanceRow]
    timeseries: list[TimeseriesPoint]
    pending_verification_queue: list[PendingVerificationItem]


def _pct(part: int, total: int) -> float:
    return round((part / total) * 100.0, 1) if total > 0 else 0.0


def _build_worker_rows(db: Session, default_currency: str, limit: int = 100) -> list[WorkerPerformanceRow]:
    pros = db.execute(
        select(ProfessionalProfile, User.email)
        .join(User, User.id == ProfessionalProfile.user_id)
        .order_by(ProfessionalProfile.created_at.desc())
        .limit(limit)
    ).all()
    if not pros:
        return []

    pro_ids = [p.id for p, _ in pros]

    # Services & category names per worker
    svc_rows = db.execute(
        select(
            ProfessionalService.professional_id,
            func.count(distinct(ProfessionalService.service_id)),
            func.array_agg(distinct(ServiceCategory.name)),
        )
        .join(Service, Service.id == ProfessionalService.service_id)
        .join(ServiceCategory, ServiceCategory.id == Service.category_id)
        .where(
            ProfessionalService.professional_id.in_(pro_ids),
            ProfessionalService.is_active.is_(True),
        )
        .group_by(ProfessionalService.professional_id)
    ).all()
    svc_map: dict[UUID, tuple[int, list[str]]] = {
        pid: (int(cnt), sorted([c for c in (cats or []) if c])) for pid, cnt, cats in svc_rows
    }

    # Booking counts & completed quoted value per worker
    bk_rows = db.execute(
        select(
            Booking.professional_id,
            func.count(Booking.id),
            func.sum(case((Booking.status == "COMPLETED", 1), else_=0)),
            func.sum(case((Booking.status == "CANCELLED", 1), else_=0)),
            func.sum(case((Booking.status.in_(("ACCEPTED", "IN_PROGRESS")), 1), else_=0)),
            func.coalesce(
                func.sum(
                    case(
                        (Booking.status == "COMPLETED", func.coalesce(Booking.quoted_amount_minor, 0)),
                        else_=0,
                    )
                ),
                0,
            ),
        )
        .where(Booking.professional_id.in_(pro_ids))
        .group_by(Booking.professional_id)
    ).all()
    bk_map = {
        pid: (int(tot), int(comp or 0), int(canc or 0), int(act or 0), int(q_minor or 0))
        for pid, tot, comp, canc, act, q_minor in bk_rows
        if pid is not None
    }

    # Captured payment totals per worker
    pay_rows = db.execute(
        select(
            PaymentRecord.payee_professional_id,
            func.coalesce(func.sum(PaymentRecord.amount_minor), 0),
            func.coalesce(func.sum(PaymentRecord.platform_fee_minor), 0),
            func.max(PaymentRecord.currency_code),
        )
        .where(
            PaymentRecord.payee_professional_id.in_(pro_ids),
            PaymentRecord.status == "CAPTURED",
        )
        .group_by(PaymentRecord.payee_professional_id)
    ).all()
    pay_map = {
        pid: (int(gross or 0), int(fee or 0), str(curr or default_currency))
        for pid, gross, fee, curr in pay_rows
    }

    result: list[WorkerPerformanceRow] = []
    for p, email in pros:
        svc_count, cats = svc_map.get(p.id, (0, []))
        tot_bk, comp_bk, canc_bk, act_bk, q_minor = bk_map.get(p.id, (0, 0, 0, 0, 0))
        gross_minor, fee_minor, curr = pay_map.get(p.id, (0, 0, default_currency))
        result.append(
            WorkerPerformanceRow(
                professional_id=p.id,
                user_id=p.user_id,
                display_name=p.display_name,
                email=email,
                city=p.city,
                verification_status=p.verification_status,
                is_accepting_bookings=p.is_accepting_bookings,
                service_count=svc_count,
                primary_categories=cats,
                total_bookings=tot_bk,
                completed_bookings=comp_bk,
                cancelled_bookings=canc_bk,
                active_bookings=act_bk,
                cancellation_rate_pct=_pct(canc_bk, tot_bk),
                average_rating=float(p.average_rating or 0),
                review_count=int(p.review_count or 0),
                completed_quoted_minor=q_minor,
                captured_gross_minor=gross_minor,
                captured_fee_minor=fee_minor,
                captured_net_earnings_minor=max(0, gross_minor - fee_minor),
                currency_code=curr,
                joined_at=p.created_at,
            )
        )

    result.sort(
        key=lambda r: (
            -r.captured_net_earnings_minor,
            -r.completed_bookings,
            -r.completed_quoted_minor,
            r.display_name.lower(),
        )
    )
    return result


def _build_category_rows(db: Session) -> list[CategoryBreakdown]:
    cats = db.execute(
        select(ServiceCategory)
        .where(ServiceCategory.is_active.is_(True))
        .order_by(ServiceCategory.sort_order.asc(), ServiceCategory.name.asc())
    ).scalars().all()
    if not cats:
        return []

    svc_counts = dict(
        db.execute(
            select(Service.category_id, func.count(Service.id))
            .where(Service.is_active.is_(True))
            .group_by(Service.category_id)
        ).all()
    )

    worker_counts = db.execute(
        select(
            Service.category_id,
            func.count(distinct(ProfessionalService.professional_id)),
            func.count(
                distinct(
                    case(
                        (
                            ProfessionalProfile.verification_status == "VERIFIED",
                            ProfessionalService.professional_id,
                        ),
                        else_=None,
                    )
                )
            ),
        )
        .join(ProfessionalService, ProfessionalService.service_id == Service.id)
        .join(
            ProfessionalProfile,
            ProfessionalProfile.id == ProfessionalService.professional_id,
        )
        .where(ProfessionalService.is_active.is_(True))
        .group_by(Service.category_id)
    ).all()
    w_map = {cid: (int(tot), int(ver)) for cid, tot, ver in worker_counts}

    bk_counts = db.execute(
        select(
            Service.category_id,
            func.count(Booking.id),
            func.sum(case((Booking.status == "COMPLETED", 1), else_=0)),
            func.sum(case((Booking.status == "CANCELLED", 1), else_=0)),
            func.coalesce(
                func.sum(
                    case(
                        (Booking.status == "COMPLETED", func.coalesce(Booking.quoted_amount_minor, 0)),
                        else_=0,
                    )
                ),
                0,
            ),
        )
        .join(Booking, Booking.service_id == Service.id)
        .group_by(Service.category_id)
    ).all()
    b_map = {
        cid: (int(tot), int(comp or 0), int(canc or 0), int(q_minor or 0))
        for cid, tot, comp, canc, q_minor in bk_counts
    }

    pay_counts = db.execute(
        select(
            Service.category_id,
            func.coalesce(
                func.sum(PaymentRecord.amount_minor - PaymentRecord.platform_fee_minor),
                0,
            ),
        )
        .join(Booking, Booking.id == PaymentRecord.booking_id)
        .join(Service, Service.id == Booking.service_id)
        .where(PaymentRecord.status == "CAPTURED")
        .group_by(Service.category_id)
    ).all()
    p_map = {cid: int(val or 0) for cid, val in pay_counts}

    rows = [
        CategoryBreakdown(
            category_id=c.id,
            category_name=c.name,
            service_count=int(svc_counts.get(c.id, 0)),
            total_workers=w_map.get(c.id, (0, 0))[0],
            verified_workers=w_map.get(c.id, (0, 0))[1],
            total_bookings=b_map.get(c.id, (0, 0, 0, 0))[0],
            completed_bookings=b_map.get(c.id, (0, 0, 0, 0))[1],
            cancelled_bookings=b_map.get(c.id, (0, 0, 0, 0))[2],
            quoted_value_minor=b_map.get(c.id, (0, 0, 0, 0))[3],
            captured_earnings_minor=p_map.get(c.id, 0),
        )
        for c in cats
    ]
    rows.sort(key=lambda r: (-r.total_workers, -r.total_bookings, r.category_name.lower()))
    return rows


@analytics_router.get("/analytics", response_model=AdminAnalyticsResponse)
def admin_analytics(
    days: int = Query(default=30, ge=7, le=365),
    admin: CurrentUser = Depends(require_roles("admin")),
    db: Session = Depends(get_db),
) -> AdminAnalyticsResponse:
    settings = get_settings()
    default_currency = settings.payment_currency or "INR"
    now = datetime.now(UTC)
    window_start = (now - timedelta(days=days - 1)).replace(hour=0, minute=0, second=0, microsecond=0)

    # Booking status counts
    status_rows = db.execute(
        select(Booking.status, func.count(Booking.id)).group_by(Booking.status)
    ).all()
    bookings_by_status = {str(k): int(v) for k, v in status_rows}
    total_bookings = sum(bookings_by_status.values())
    completed_bookings = bookings_by_status.get("COMPLETED", 0)
    cancelled_bookings = bookings_by_status.get("CANCELLED", 0)
    active_bookings = bookings_by_status.get("ACCEPTED", 0) + bookings_by_status.get("IN_PROGRESS", 0)
    pending_bookings = (
        bookings_by_status.get("REQUESTED", 0)
        + bookings_by_status.get("MATCHING", 0)
        + bookings_by_status.get("OFFERED", 0)
    )

    # Professional status counts
    pro_status_rows = db.execute(
        select(ProfessionalProfile.verification_status, func.count(ProfessionalProfile.id)).group_by(
            ProfessionalProfile.verification_status
        )
    ).all()
    pro_by_status = {str(k): int(v) for k, v in pro_status_rows}
    total_professionals = sum(pro_by_status.values())

    # Verification queue status counts
    ver_status_rows = db.execute(
        select(ProfessionalVerification.status, func.count(ProfessionalVerification.id)).group_by(
            ProfessionalVerification.status
        )
    ).all()
    ver_by_status = {str(k): int(v) for k, v in ver_status_rows}

    # Payment & quoted earnings totals
    pay_gross, pay_fee, pay_curr = db.execute(
        select(
            func.coalesce(func.sum(PaymentRecord.amount_minor), 0),
            func.coalesce(func.sum(PaymentRecord.platform_fee_minor), 0),
            func.max(PaymentRecord.currency_code),
        ).where(PaymentRecord.status == "CAPTURED")
    ).one()
    total_gross_captured = int(pay_gross or 0)
    total_platform_fee = int(pay_fee or 0)
    total_worker_earnings = max(0, total_gross_captured - total_platform_fee)

    refunded_minor = int(
        db.execute(
            select(func.coalesce(func.sum(Refund.amount_minor), 0)).where(
                Refund.status.in_(("SUCCEEDED", "COMPLETED", "REFUNDED"))
            )
        ).scalar_one()
        or 0
    )

    completed_quoted_minor = int(
        db.execute(
            select(func.coalesce(func.sum(Booking.quoted_amount_minor), 0)).where(
                Booking.status == "COMPLETED"
            )
        ).scalar_one()
        or 0
    )
    cancelled_quoted_minor = int(
        db.execute(
            select(func.coalesce(func.sum(Booking.quoted_amount_minor), 0)).where(
                Booking.status == "CANCELLED"
            )
        ).scalar_one()
        or 0
    )

    avg_rating = db.execute(select(func.avg(Review.rating)).where(Review.hidden_at.is_(None))).scalar_one()

    summary = AnalyticsSummary(
        window_days=days,
        currency_code=str(pay_curr or default_currency),
        payments_enabled=bool(settings.payments_enabled),
        total_users=db.execute(select(func.count(User.id))).scalar_one(),
        active_users=db.execute(select(func.count(User.id)).where(User.status == "ACTIVE")).scalar_one(),
        suspended_users=db.execute(
            select(func.count(User.id)).where(User.status == "SUSPENDED")
        ).scalar_one(),
        new_users_in_window=db.execute(
            select(func.count(User.id)).where(User.created_at >= window_start)
        ).scalar_one(),
        total_professionals=total_professionals,
        verified_professionals=pro_by_status.get("VERIFIED", 0),
        pending_professionals=pro_by_status.get("PENDING_REVIEW", 0),
        unverified_professionals=pro_by_status.get("UNVERIFIED", 0),
        rejected_professionals=pro_by_status.get("REJECTED", 0),
        accepting_professionals=db.execute(
            select(func.count(ProfessionalProfile.id)).where(
                ProfessionalProfile.is_accepting_bookings.is_(True)
            )
        ).scalar_one(),
        pending_verifications=ver_by_status.get("PENDING_REVIEW", 0),
        approved_verifications=ver_by_status.get("APPROVED", 0),
        rejected_verifications=ver_by_status.get("REJECTED", 0),
        total_categories=db.execute(select(func.count(ServiceCategory.id))).scalar_one(),
        total_services=db.execute(select(func.count(Service.id))).scalar_one(),
        total_skills=db.execute(select(func.count(Skill.id))).scalar_one(),
        total_bookings=total_bookings,
        completed_bookings=completed_bookings,
        cancelled_bookings=cancelled_bookings,
        active_bookings=active_bookings,
        pending_bookings=pending_bookings,
        rejected_bookings=bookings_by_status.get("REJECTED", 0),
        expired_bookings=bookings_by_status.get("EXPIRED", 0),
        disputed_bookings=bookings_by_status.get("DISPUTED", 0),
        cancellation_rate_pct=_pct(cancelled_bookings, total_bookings),
        completion_rate_pct=_pct(completed_bookings, total_bookings),
        open_disputes=db.execute(
            select(func.count(Dispute.id)).where(Dispute.status.in_(("OPEN", "UNDER_REVIEW")))
        ).scalar_one(),
        total_disputes=db.execute(select(func.count(Dispute.id))).scalar_one(),
        total_reviews=db.execute(select(func.count(Review.id))).scalar_one(),
        average_platform_rating=round(float(avg_rating), 2) if avg_rating is not None else 0.0,
        total_worker_earnings_minor=total_worker_earnings,
        total_gross_captured_minor=total_gross_captured,
        total_platform_fee_minor=total_platform_fee,
        total_refunded_minor=refunded_minor,
        total_completed_quoted_minor=completed_quoted_minor,
        total_cancelled_quoted_minor=cancelled_quoted_minor,
        pending_outbox_events=db.execute(
            select(func.count(OutboxEvent.id)).where(OutboxEvent.status == "PENDING")
        ).scalar_one(),
        failed_outbox_events=db.execute(
            select(func.count(OutboxEvent.id)).where(OutboxEvent.status == "FAILED")
        ).scalar_one(),
    )

    # Top services breakdown
    svc_worker_sub = (
        select(
            ProfessionalService.service_id.label("sid"),
            func.count(distinct(ProfessionalService.professional_id)).label("worker_count"),
        )
        .where(ProfessionalService.is_active.is_(True))
        .group_by(ProfessionalService.service_id)
        .subquery()
    )
    svc_bk_sub = (
        select(
            Booking.service_id.label("sid"),
            func.count(Booking.id).label("total_bookings"),
            func.sum(case((Booking.status == "COMPLETED", 1), else_=0)).label("completed_bookings"),
            func.sum(case((Booking.status == "CANCELLED", 1), else_=0)).label("cancelled_bookings"),
            func.coalesce(
                func.sum(
                    case(
                        (Booking.status == "COMPLETED", func.coalesce(Booking.quoted_amount_minor, 0)),
                        else_=0,
                    )
                ),
                0,
            ).label("quoted_value_minor"),
        )
        .group_by(Booking.service_id)
        .subquery()
    )
    top_svc_rows = db.execute(
        select(
            Service.id,
            Service.name,
            ServiceCategory.name,
            func.coalesce(svc_worker_sub.c.worker_count, 0),
            func.coalesce(svc_bk_sub.c.total_bookings, 0),
            func.coalesce(svc_bk_sub.c.completed_bookings, 0),
            func.coalesce(svc_bk_sub.c.cancelled_bookings, 0),
            func.coalesce(svc_bk_sub.c.quoted_value_minor, 0),
        )
        .join(ServiceCategory, ServiceCategory.id == Service.category_id)
        .outerjoin(svc_worker_sub, svc_worker_sub.c.sid == Service.id)
        .outerjoin(svc_bk_sub, svc_bk_sub.c.sid == Service.id)
        .where(Service.is_active.is_(True))
        .order_by(
            func.coalesce(svc_bk_sub.c.total_bookings, 0).desc(),
            func.coalesce(svc_worker_sub.c.worker_count, 0).desc(),
            Service.name.asc(),
        )
        .limit(12)
    ).all()
    top_services = [
        ServiceBreakdown(
            service_id=sid,
            service_name=sname,
            category_name=cname,
            worker_count=int(wc or 0),
            total_bookings=int(tb or 0),
            completed_bookings=int(cb or 0),
            cancelled_bookings=int(xb or 0),
            quoted_value_minor=int(qv or 0),
        )
        for sid, sname, cname, wc, tb, cb, xb, qv in top_svc_rows
    ]

    # Time-series trend buckets
    granularity = "day" if days <= 90 else "week"
    bk_bucket = func.date_trunc(granularity, Booking.created_at).label("bucket")
    bk_series_rows = db.execute(
        select(
            bk_bucket,
            func.count(Booking.id),
            func.sum(case((Booking.status == "COMPLETED", 1), else_=0)),
            func.sum(case((Booking.status == "CANCELLED", 1), else_=0)),
            func.coalesce(
                func.sum(
                    case(
                        (Booking.status == "COMPLETED", func.coalesce(Booking.quoted_amount_minor, 0)),
                        else_=0,
                    )
                ),
                0,
            ),
        )
        .where(Booking.created_at >= window_start)
        .group_by(bk_bucket)
    ).all()
    bk_series = {
        b.date().isoformat(): (int(tot), int(comp or 0), int(canc or 0), int(qv or 0))
        for b, tot, comp, canc, qv in bk_series_rows
    }

    usr_bucket = func.date_trunc(granularity, User.created_at).label("bucket")
    usr_series = {
        b.date().isoformat(): int(c)
        for b, c in db.execute(
            select(usr_bucket, func.count(User.id))
            .where(User.created_at >= window_start)
            .group_by(usr_bucket)
        ).all()
    }

    pro_bucket = func.date_trunc(granularity, ProfessionalProfile.created_at).label("bucket")
    pro_series = {
        b.date().isoformat(): int(c)
        for b, c in db.execute(
            select(pro_bucket, func.count(ProfessionalProfile.id))
            .where(ProfessionalProfile.created_at >= window_start)
            .group_by(pro_bucket)
        ).all()
    }

    pay_bucket = func.date_trunc(granularity, PaymentRecord.created_at).label("bucket")
    pay_series = {
        b.date().isoformat(): int(v or 0)
        for b, v in db.execute(
            select(
                pay_bucket,
                func.coalesce(
                    func.sum(PaymentRecord.amount_minor - PaymentRecord.platform_fee_minor), 0
                ),
            )
            .where(PaymentRecord.status == "CAPTURED", PaymentRecord.created_at >= window_start)
            .group_by(pay_bucket)
        ).all()
    }

    timeseries: list[TimeseriesPoint] = []
    if granularity == "day":
        cursor = window_start.date()
        end_date = now.date()
        while cursor <= end_date:
            key = cursor.isoformat()
            tot, comp, canc, qv = bk_series.get(key, (0, 0, 0, 0))
            timeseries.append(
                TimeseriesPoint(
                    bucket_date=key,
                    bookings_created=tot,
                    bookings_completed=comp,
                    bookings_cancelled=canc,
                    new_users=usr_series.get(key, 0),
                    new_workers=pro_series.get(key, 0),
                    captured_earnings_minor=pay_series.get(key, 0),
                    completed_quoted_minor=qv,
                )
            )
            cursor += timedelta(days=1)
    else:
        # Align cursor to Monday matching Postgres date_trunc('week', ...)
        cursor = window_start.date() - timedelta(days=window_start.date().weekday())
        end_date = now.date()
        while cursor <= end_date:
            key = cursor.isoformat()
            tot, comp, canc, qv = bk_series.get(key, (0, 0, 0, 0))
            timeseries.append(
                TimeseriesPoint(
                    bucket_date=key,
                    bookings_created=tot,
                    bookings_completed=comp,
                    bookings_cancelled=canc,
                    new_users=usr_series.get(key, 0),
                    new_workers=pro_series.get(key, 0),
                    captured_earnings_minor=pay_series.get(key, 0),
                    completed_quoted_minor=qv,
                )
            )
            cursor += timedelta(days=7)

    # Pending worker document verification queue
    pending_rows = db.execute(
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
        .where(ProfessionalVerification.status == "PENDING_REVIEW")
        .order_by(ProfessionalVerification.submitted_at.asc())
        .limit(10)
    ).all()
    pending_queue = [
        PendingVerificationItem(
            id=ver.id,
            professional_id=ver.professional_id,
            professional_name=pname,
            professional_email=pemail,
            city=pcity,
            status=ver.status,
            submitted_at=ver.submitted_at,
            documents=[ProDocumentResponse.model_validate(d) for d in ver.documents],
        )
        for ver, pname, pcity, pemail in pending_rows
    ]

    return AdminAnalyticsResponse(
        summary=summary,
        bookings_by_status=bookings_by_status,
        workers_by_category=_build_category_rows(db),
        top_services=top_services,
        worker_performance=_build_worker_rows(db, default_currency=default_currency),
        timeseries=timeseries,
        pending_verification_queue=pending_queue,
    )


@analytics_router.get("/analytics/export")
def export_analytics_csv(
    dataset: Literal["workers", "categories", "bookings"] = Query(default="workers"),
    admin: CurrentUser = Depends(require_roles("admin")),
    db: Session = Depends(get_db),
) -> StreamingResponse:
    default_currency = get_settings().payment_currency or "INR"
    buf = io.StringIO()
    writer = csv.writer(buf)

    if dataset == "workers":
        writer.writerow(
            [
                "professional_id",
                "display_name",
                "email",
                "city",
                "verification_status",
                "accepting_bookings",
                "service_count",
                "categories",
                "total_bookings",
                "completed_bookings",
                "cancelled_bookings",
                "active_bookings",
                "cancellation_rate_pct",
                "average_rating",
                "review_count",
                "completed_quoted_amount",
                "captured_gross",
                "platform_fee",
                "captured_net_earnings",
                "currency",
                "joined_at",
            ]
        )
        for r in _build_worker_rows(db, default_currency=default_currency, limit=5000):
            writer.writerow(
                [
                    _csv_safe(str(r.professional_id)),
                    _csv_safe(r.display_name),
                    _csv_safe(r.email),
                    _csv_safe(r.city),
                    r.verification_status,
                    r.is_accepting_bookings,
                    r.service_count,
                    _csv_safe("; ".join(r.primary_categories)),
                    r.total_bookings,
                    r.completed_bookings,
                    r.cancelled_bookings,
                    r.active_bookings,
                    r.cancellation_rate_pct,
                    r.average_rating,
                    r.review_count,
                    round(r.completed_quoted_minor / 100.0, 2),
                    round(r.captured_gross_minor / 100.0, 2),
                    round(r.captured_fee_minor / 100.0, 2),
                    round(r.captured_net_earnings_minor / 100.0, 2),
                    r.currency_code,
                    r.joined_at.isoformat(),
                ]
            )
    elif dataset == "categories":
        writer.writerow(
            [
                "category_name",
                "service_count",
                "total_workers",
                "verified_workers",
                "total_bookings",
                "completed_bookings",
                "cancelled_bookings",
                "completed_quoted_amount",
                "captured_worker_earnings",
            ]
        )
        for c in _build_category_rows(db):
            writer.writerow(
                [
                    _csv_safe(c.category_name),
                    c.service_count,
                    c.total_workers,
                    c.verified_workers,
                    c.total_bookings,
                    c.completed_bookings,
                    c.cancelled_bookings,
                    round(c.quoted_value_minor / 100.0, 2),
                    round(c.captured_earnings_minor / 100.0, 2),
                ]
            )
    else:
        writer.writerow(
            [
                "reference_code",
                "status",
                "service_name",
                "category_name",
                "worker_name",
                "city",
                "quoted_amount",
                "currency",
                "created_at",
                "scheduled_start",
            ]
        )
        rows = db.execute(
            select(
                Booking,
                Service.name,
                ServiceCategory.name,
                ProfessionalProfile.display_name,
            )
            .join(Service, Service.id == Booking.service_id)
            .join(ServiceCategory, ServiceCategory.id == Service.category_id)
            .outerjoin(ProfessionalProfile, ProfessionalProfile.id == Booking.professional_id)
            .order_by(Booking.created_at.desc())
            .limit(5000)
        ).all()
        for b, sname, cname, pname in rows:
            writer.writerow(
                [
                    _csv_safe(b.reference_code),
                    b.status,
                    _csv_safe(sname),
                    _csv_safe(cname),
                    _csv_safe(pname or ""),
                    _csv_safe(b.city),
                    round((b.quoted_amount_minor or 0) / 100.0, 2),
                    b.currency_code or default_currency,
                    b.created_at.isoformat(),
                    b.scheduled_start.isoformat() if b.scheduled_start else "",
                ]
            )

    filename = f"crewline-{dataset}-{datetime.now(UTC).strftime('%Y%m%d')}.csv"
    buf.seek(0)
    return StreamingResponse(
        iter([buf.getvalue()]),
        media_type="text/csv; charset=utf-8",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )
