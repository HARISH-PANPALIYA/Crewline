import hashlib
import json
import secrets
from datetime import UTC, datetime, timedelta
from decimal import Decimal
from typing import Any
from uuid import UUID

from apps.api.src.core.config import get_settings
from apps.api.src.core.errors import (
    ConflictError,
    ForbiddenError,
    NotFoundError,
    ValidationAppError,
)
from apps.api.src.core.metrics import BOOKING_TRANSITIONS_TOTAL
from apps.api.src.modules.audit.service import record_audit_event
from apps.api.src.modules.bookings.models import (
    Booking,
    BookingAssignment,
    BookingEvent,
    BookingStatusHistory,
    IdempotencyKey,
)
from apps.api.src.modules.bookings.policies import (
    assert_can_view_booking,
    assert_valid_transition,
    resolve_actor_role,
)
from apps.api.src.modules.catalog.models import Service
from apps.api.src.modules.identity.dependencies import CurrentUser
from apps.api.src.modules.identity.models import User
from apps.api.src.modules.locations.routes import point_wkt
from apps.api.src.modules.matching.service import search_matching_professionals
from apps.api.src.modules.notifications.service import (
    create_in_app_notification,
    enqueue_outbox_event,
)
from apps.api.src.modules.professionals.models import ProfessionalProfile, ProfessionalService
from sqlalchemy import func, select, text
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session


def _generate_reference_code() -> str:
    return f"CL-{secrets.token_hex(4).upper()}"


def _hash_request(payload: dict[str, Any]) -> str:
    canonical = json.dumps(payload, sort_keys=True, default=str)
    return hashlib.sha256(canonical.encode("utf-8")).hexdigest()


def _get_user_pro_id(db: Session, user_id: UUID) -> UUID | None:
    return db.execute(
        select(ProfessionalProfile.id).where(ProfessionalProfile.user_id == user_id)
    ).scalar_one_or_none()


def check_idempotency(
    db: Session, *, user_id: UUID, endpoint: str, key: str | None, payload: dict[str, Any]
) -> dict[str, Any] | None:
    if not key:
        return None
    req_hash = _hash_request(payload)
    row = db.execute(
        select(IdempotencyKey).where(
            IdempotencyKey.user_id == user_id,
            IdempotencyKey.endpoint == endpoint,
            IdempotencyKey.idempotency_key == key,
        )
    ).scalar_one_or_none()
    if row is None:
        return None
    if row.expires_at < datetime.now(UTC):
        db.delete(row)
        db.flush()
        return None
    if row.request_hash != req_hash:
        raise ConflictError(
            "Idempotency-Key was already used with a different request payload.",
            code="idempotency_key_conflict",
        )
    return row.response_body


def store_idempotency(
    db: Session,
    *,
    user_id: UUID,
    endpoint: str,
    key: str | None,
    payload: dict[str, Any],
    status_code: int,
    response_body: dict[str, Any],
) -> None:
    if not key:
        return
    db.add(
        IdempotencyKey(
            user_id=user_id,
            endpoint=endpoint,
            idempotency_key=key,
            request_hash=_hash_request(payload),
            response_status=status_code,
            response_body=response_body,
            expires_at=datetime.now(UTC) + timedelta(hours=24),
        )
    )


def serialize_booking(db: Session, booking: Booking) -> dict[str, Any]:
    coords = (
        db.execute(
            text(
                "SELECT ST_Y(service_location::geometry) AS lat, ST_X(service_location::geometry) AS lng "
                "FROM bookings WHERE id = :id"
            ),
            {"id": booking.id},
        )
        .mappings()
        .one()
    )

    svc = db.execute(select(Service).where(Service.id == booking.service_id)).scalar_one_or_none()
    customer_name = db.execute(
        select(User.full_name).where(User.id == booking.customer_id)
    ).scalar_one_or_none()
    pro_name = None
    if booking.professional_id is not None:
        pro_name = db.execute(
            select(ProfessionalProfile.display_name).where(
                ProfessionalProfile.id == booking.professional_id
            )
        ).scalar_one_or_none()

    history = (
        db.execute(
            select(BookingStatusHistory)
            .where(BookingStatusHistory.booking_id == booking.id)
            .order_by(BookingStatusHistory.created_at.asc())
        )
        .scalars()
        .all()
    )
    assignments = (
        db.execute(
            select(BookingAssignment)
            .where(BookingAssignment.booking_id == booking.id)
            .order_by(BookingAssignment.created_at.desc())
        )
        .scalars()
        .all()
    )
    assignment_pro_names: dict[UUID, str] = {}
    if assignments:
        pids = [a.professional_id for a in assignments]
        for pid, dname in db.execute(
            select(ProfessionalProfile.id, ProfessionalProfile.display_name).where(
                ProfessionalProfile.id.in_(pids)
            )
        ).all():
            assignment_pro_names[pid] = dname

    return {
        "id": str(booking.id),
        "reference_code": booking.reference_code,
        "customer_id": str(booking.customer_id),
        "customer_name": customer_name,
        "professional_id": str(booking.professional_id) if booking.professional_id else None,
        "professional_name": pro_name,
        "service_id": str(booking.service_id),
        "service_name": svc.name if svc else "",
        "status": booking.status,
        "lat": float(coords["lat"]),
        "lng": float(coords["lng"]),
        "address_line1": booking.address_line1,
        "address_line2": booking.address_line2,
        "city": booking.city,
        "postal_code": booking.postal_code,
        "country_code": booking.country_code,
        "scheduled_start": booking.scheduled_start.isoformat() if booking.scheduled_start else None,
        "scheduled_end": booking.scheduled_end.isoformat() if booking.scheduled_end else None,
        "description": booking.description,
        "quoted_amount_minor": booking.quoted_amount_minor,
        "currency_code": booking.currency_code,
        "version": booking.version,
        "created_at": booking.created_at.isoformat(),
        "updated_at": booking.updated_at.isoformat(),
        "history": [
            {
                "id": str(h.id),
                "from_status": h.from_status,
                "to_status": h.to_status,
                "changed_by": str(h.changed_by) if h.changed_by else None,
                "reason": h.reason,
                "created_at": h.created_at.isoformat(),
            }
            for h in history
        ],
        "assignments": [
            {
                "id": str(a.id),
                "professional_id": str(a.professional_id),
                "professional_name": assignment_pro_names.get(a.professional_id, ""),
                "status": a.status,
                "match_score": float(a.match_score) if a.match_score is not None else None,
                "distance_meters": a.distance_meters,
                "expires_at": a.expires_at.isoformat() if a.expires_at else None,
                "responded_at": a.responded_at.isoformat() if a.responded_at else None,
            }
            for a in assignments
        ],
    }


def _append_transition(
    db: Session,
    *,
    booking: Booking,
    from_status: str | None,
    to_status: str,
    actor_id: UUID | None,
    reason: str | None = None,
    metadata: dict[str, Any] | None = None,
) -> None:
    booking.status = to_status
    booking.version += 1
    db.add(
        BookingStatusHistory(
            booking_id=booking.id,
            from_status=from_status,
            to_status=to_status,
            changed_by=actor_id,
            reason=reason,
            metadata_json=metadata or {},
        )
    )
    db.add(
        BookingEvent(
            booking_id=booking.id,
            actor_id=actor_id,
            event_type=f"booking.{to_status.lower()}",
            payload={"from": from_status, "to": to_status, "reason": reason},
        )
    )
    if from_status is not None:
        BOOKING_TRANSITIONS_TOTAL.labels(from_status=from_status, to_status=to_status).inc()


def create_booking(
    db: Session,
    *,
    customer: CurrentUser,
    service_id: UUID,
    lat: float,
    lng: float,
    address_line1: str,
    address_line2: str,
    city: str,
    postal_code: str,
    country_code: str,
    scheduled_start: datetime | None,
    scheduled_end: datetime | None,
    description: str,
    preferred_professional_id: UUID | None = None,
    radius_km: float = 25.0,
    idempotency_key: str | None = None,
) -> dict[str, Any]:
    raw_payload = {
        "service_id": str(service_id),
        "lat": lat,
        "lng": lng,
        "address_line1": address_line1,
        "scheduled_start": scheduled_start.isoformat() if scheduled_start else None,
        "scheduled_end": scheduled_end.isoformat() if scheduled_end else None,
        "preferred_professional_id": str(preferred_professional_id)
        if preferred_professional_id
        else None,
    }
    cached = check_idempotency(
        db,
        user_id=customer.id,
        endpoint="POST:/api/v1/bookings",
        key=idempotency_key,
        payload=raw_payload,
    )
    if cached is not None:
        return cached

    service = db.execute(
        select(Service).where(Service.id == service_id, Service.is_active.is_(True))
    ).scalar_one_or_none()
    if service is None:
        raise NotFoundError("Service not found or inactive.")

    if scheduled_start and scheduled_end and scheduled_end <= scheduled_start:
        raise ValidationAppError("scheduled_end must be after scheduled_start.")

    settings = get_settings()
    quoted_minor: int | None = None
    currency = settings.payment_currency

    if preferred_professional_id is not None:
        pro = db.execute(
            select(ProfessionalProfile).where(ProfessionalProfile.id == preferred_professional_id)
        ).scalar_one_or_none()
        if pro is None or pro.verification_status == "SUSPENDED":
            raise NotFoundError("Selected professional not found.")
        if not pro.is_accepting_bookings:
            raise ConflictError(
                "This worker is currently inactive and not accepting new job requests.",
                code="professional_inactive",
            )
        if pro.user_id == customer.id:
            raise ValidationAppError("You cannot book yourself.")
        pro_svc = db.execute(
            select(ProfessionalService).where(
                ProfessionalService.professional_id == pro.id,
                ProfessionalService.service_id == service.id,
                ProfessionalService.is_active.is_(True),
            )
        ).scalar_one_or_none()
        if pro_svc is None:
            raise ValidationAppError("Selected professional does not offer this service.")
        quoted_minor = pro_svc.base_rate_minor
        currency = pro_svc.currency_code or currency

    booking = Booking(
        reference_code=_generate_reference_code(),
        customer_id=customer.id,
        professional_id=None,
        service_id=service.id,
        status="REQUESTED",
        service_location=point_wkt(lat, lng),
        address_line1=address_line1.strip(),
        address_line2=address_line2.strip(),
        city=city.strip(),
        postal_code=postal_code.strip(),
        country_code=country_code.strip().upper(),
        scheduled_start=scheduled_start,
        scheduled_end=scheduled_end,
        description=description.strip(),
        quoted_amount_minor=quoted_minor,
        currency_code=currency,
        version=1,
    )
    db.add(booking)
    db.flush()

    db.add(
        BookingStatusHistory(
            booking_id=booking.id,
            from_status=None,
            to_status="REQUESTED",
            changed_by=customer.id,
            reason="Booking request submitted",
            metadata_json={},
        )
    )

    if preferred_professional_id is not None:
        _append_transition(
            db,
            booking=booking,
            from_status="REQUESTED",
            to_status="OFFERED",
            actor_id=customer.id,
            reason="Direct offer sent to selected professional",
        )
        db.add(
            BookingAssignment(
                booking_id=booking.id,
                professional_id=preferred_professional_id,
                status="OFFERED",
                expires_at=datetime.now(UTC) + timedelta(hours=24),
            )
        )
        pro_user_id = db.execute(
            select(ProfessionalProfile.user_id).where(
                ProfessionalProfile.id == preferred_professional_id
            )
        ).scalar_one()
        create_in_app_notification(
            db,
            user_id=pro_user_id,
            notification_type="booking.offered",
            title=f"New service request: {service.name}",
            body=f"Booking {booking.reference_code} in {booking.city} is awaiting your response.",
            data={"booking_id": str(booking.id), "reference_code": booking.reference_code},
        )
    else:
        # Auto-match top available professionals using PostGIS matching engine
        matches, _, _ = search_matching_professionals(
            db,
            service_id=service.id,
            lat=lat,
            lng=lng,
            radius_km=radius_km,
            requested_start=scheduled_start,
            requested_end=scheduled_end,
            page=1,
            page_size=5,
        )
        _append_transition(
            db,
            booking=booking,
            from_status="REQUESTED",
            to_status="MATCHING",
            actor_id=customer.id,
            reason=f"Matched {len(matches)} eligible professional(s)",
        )
        if matches:
            _append_transition(
                db,
                booking=booking,
                from_status="MATCHING",
                to_status="OFFERED",
                actor_id=customer.id,
                reason=f"Offered to top {len(matches)} matched professional(s)",
            )
            expires = datetime.now(UTC) + timedelta(hours=24)
            for m in matches:
                db.add(
                    BookingAssignment(
                        booking_id=booking.id,
                        professional_id=m["professional_id"],
                        status="OFFERED",
                        match_score=Decimal(str(m["match_score"])),
                        distance_meters=m["distance_meters"],
                        expires_at=expires,
                    )
                )
                pro_uid = db.execute(
                    select(ProfessionalProfile.user_id).where(
                        ProfessionalProfile.id == m["professional_id"]
                    )
                ).scalar_one()
                create_in_app_notification(
                    db,
                    user_id=pro_uid,
                    notification_type="booking.offered",
                    title=f"New matched job: {service.name}",
                    body=f"Booking {booking.reference_code} in {booking.city} matched your profile.",
                    data={"booking_id": str(booking.id), "reference_code": booking.reference_code},
                )

    record_audit_event(
        db,
        action="booking.created",
        resource_type="booking",
        resource_id=booking.id,
        actor_id=customer.id,
        actor_role="customer",
        after_state={"reference_code": booking.reference_code, "status": booking.status},
    )
    enqueue_outbox_event(
        db,
        aggregate_type="booking",
        aggregate_id=booking.id,
        event_type="booking.created",
        payload={
            "booking_id": str(booking.id),
            "reference_code": booking.reference_code,
            "status": booking.status,
        },
    )

    db.flush()
    result = serialize_booking(db, booking)
    store_idempotency(
        db,
        user_id=customer.id,
        endpoint="POST:/api/v1/bookings",
        key=idempotency_key,
        payload=raw_payload,
        status_code=201,
        response_body=result,
    )
    try:
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        if idempotency_key:
            replay = check_idempotency(
                db,
                user_id=customer.id,
                endpoint="POST:/api/v1/bookings",
                key=idempotency_key,
                payload=raw_payload,
            )
            if replay is not None:
                return replay
        raise ConflictError(
            "Concurrent conflicting booking operation. Please retry.",
            code="booking_conflict",
        ) from exc
    return result


def get_booking_detail(db: Session, *, booking_id: UUID, user: CurrentUser) -> dict[str, Any]:
    booking = db.execute(select(Booking).where(Booking.id == booking_id)).scalar_one_or_none()
    if booking is None:
        raise NotFoundError("Booking not found.")
    pro_id = _get_user_pro_id(db, user.id)
    has_offer = False
    if pro_id is not None:
        has_offer = (
            db.execute(
                select(BookingAssignment.id).where(
                    BookingAssignment.booking_id == booking.id,
                    BookingAssignment.professional_id == pro_id,
                )
            ).first()
            is not None
        )
    assert_can_view_booking(user, booking, pro_id, has_offer_for_pro=has_offer)
    return serialize_booking(db, booking)


def accept_booking_offer(db: Session, *, booking_id: UUID, pro_user: CurrentUser) -> dict[str, Any]:
    pro = db.execute(
        select(ProfessionalProfile).where(ProfessionalProfile.user_id == pro_user.id)
    ).scalar_one_or_none()
    if pro is None:
        raise ForbiddenError("Professional profile required.")

    # Row-level lock prevents two professionals from accepting the same booking concurrently!
    booking = db.execute(
        select(Booking).where(Booking.id == booking_id).with_for_update()
    ).scalar_one_or_none()
    if booking is None:
        raise NotFoundError("Booking not found.")

    assignment = db.execute(
        select(BookingAssignment)
        .where(
            BookingAssignment.booking_id == booking.id,
            BookingAssignment.professional_id == pro.id,
            BookingAssignment.status == "OFFERED",
        )
        .with_for_update()
    ).scalar_one_or_none()
    if assignment is None:
        raise ForbiddenError("No active offer found for your profile on this booking.")

    if booking.status != "OFFERED" or booking.professional_id is not None:
        raise ConflictError(
            "This booking has already been accepted or is no longer open.",
            code="booking_already_claimed",
        )

    assert_valid_transition(booking.status, "ACCEPTED", "professional")
    now = datetime.now(UTC)

    # Check overlapping accepted/in-progress booking for this pro
    if booking.scheduled_start and booking.scheduled_end:
        overlap = db.execute(
            select(Booking.id).where(
                Booking.professional_id == pro.id,
                Booking.id != booking.id,
                Booking.status.in_(("ACCEPTED", "IN_PROGRESS")),
                Booking.scheduled_start < booking.scheduled_end,
                Booking.scheduled_end > booking.scheduled_start,
            )
        ).first()
        if overlap is not None:
            raise ConflictError(
                "You already have another confirmed booking during this time window.",
                code="schedule_conflict",
            )

    assignment.status = "ACCEPTED"
    assignment.responded_at = now
    booking.professional_id = pro.id

    # Withdraw other open offers atomically
    others = (
        db.execute(
            select(BookingAssignment).where(
                BookingAssignment.booking_id == booking.id,
                BookingAssignment.id != assignment.id,
                BookingAssignment.status == "OFFERED",
            )
        )
        .scalars()
        .all()
    )
    for other in others:
        other.status = "WITHDRAWN"
        other.responded_at = now

    _append_transition(
        db,
        booking=booking,
        from_status="OFFERED",
        to_status="ACCEPTED",
        actor_id=pro_user.id,
        reason=f"Accepted by {pro.display_name}",
    )
    create_in_app_notification(
        db,
        user_id=booking.customer_id,
        notification_type="booking.accepted",
        title=f"Booking {booking.reference_code} accepted",
        body=f"{pro.display_name} has accepted your service request.",
        data={"booking_id": str(booking.id)},
    )
    record_audit_event(
        db,
        action="booking.accepted",
        resource_type="booking",
        resource_id=booking.id,
        actor_id=pro_user.id,
        actor_role="professional",
    )
    db.commit()
    db.refresh(booking)
    return serialize_booking(db, booking)


def reject_booking_offer(
    db: Session, *, booking_id: UUID, pro_user: CurrentUser, reason: str | None = None
) -> dict[str, Any]:
    pro = db.execute(
        select(ProfessionalProfile).where(ProfessionalProfile.user_id == pro_user.id)
    ).scalar_one_or_none()
    if pro is None:
        raise ForbiddenError("Professional profile required.")

    booking = db.execute(
        select(Booking).where(Booking.id == booking_id).with_for_update()
    ).scalar_one_or_none()
    if booking is None:
        raise NotFoundError("Booking not found.")

    assignment = db.execute(
        select(BookingAssignment)
        .where(
            BookingAssignment.booking_id == booking.id,
            BookingAssignment.professional_id == pro.id,
            BookingAssignment.status == "OFFERED",
        )
        .with_for_update()
    ).scalar_one_or_none()
    if assignment is None:
        raise ForbiddenError("No active offer found for your profile on this booking.")

    assignment.status = "REJECTED"
    assignment.responded_at = datetime.now(UTC)

    remaining = db.execute(
        select(func.count(BookingAssignment.id)).where(
            BookingAssignment.booking_id == booking.id,
            BookingAssignment.status == "OFFERED",
        )
    ).scalar_one()
    if remaining == 0 and booking.status == "OFFERED":
        _append_transition(
            db,
            booking=booking,
            from_status="OFFERED",
            to_status="REJECTED",
            actor_id=pro_user.id,
            reason=reason or "All offers rejected",
        )
        create_in_app_notification(
            db,
            user_id=booking.customer_id,
            notification_type="booking.rejected",
            title=f"Booking {booking.reference_code} declined",
            body="The offered professional(s) declined this request. You may select another professional.",
            data={"booking_id": str(booking.id)},
        )
    db.commit()
    db.refresh(booking)
    return serialize_booking(db, booking)


def transition_booking(
    db: Session,
    *,
    booking_id: UUID,
    user: CurrentUser,
    target_status: str,
    reason: str | None = None,
) -> dict[str, Any]:
    booking = db.execute(
        select(Booking).where(Booking.id == booking_id).with_for_update()
    ).scalar_one_or_none()
    if booking is None:
        raise NotFoundError("Booking not found.")

    pro_id = _get_user_pro_id(db, user.id)
    actor_role = resolve_actor_role(user, booking, pro_id)
    if actor_role == "unauthorized":
        raise ForbiddenError("You do not have permission to modify this booking.")

    from_status = booking.status
    assert_valid_transition(from_status, target_status, actor_role)
    _append_transition(
        db,
        booking=booking,
        from_status=from_status,
        to_status=target_status,
        actor_id=user.id,
        reason=reason,
    )

    if target_status == "COMPLETED" and booking.professional_id is not None:
        pro = db.execute(
            select(ProfessionalProfile).where(ProfessionalProfile.id == booking.professional_id)
        ).scalar_one()
        pro.completed_booking_count += 1
        create_in_app_notification(
            db,
            user_id=booking.customer_id,
            notification_type="booking.completed",
            title=f"Booking {booking.reference_code} completed",
            body="Your service is complete. You can now leave a review.",
            data={"booking_id": str(booking.id)},
        )
    elif target_status == "CANCELLED":
        notify_user = None
        if actor_role == "customer" and booking.professional_id is not None:
            notify_user = db.execute(
                select(ProfessionalProfile.user_id).where(
                    ProfessionalProfile.id == booking.professional_id
                )
            ).scalar_one_or_none()
        elif actor_role == "professional":
            notify_user = booking.customer_id
        if notify_user is not None:
            create_in_app_notification(
                db,
                user_id=notify_user,
                notification_type="booking.cancelled",
                title=f"Booking {booking.reference_code} cancelled",
                body=reason or "This booking has been cancelled.",
                data={"booking_id": str(booking.id)},
            )
    elif target_status == "IN_PROGRESS":
        create_in_app_notification(
            db,
            user_id=booking.customer_id,
            notification_type="booking.in_progress",
            title=f"Work started on {booking.reference_code}",
            body="Your professional has marked this booking as in progress.",
            data={"booking_id": str(booking.id)},
        )

    record_audit_event(
        db,
        action=f"booking.{target_status.lower()}",
        resource_type="booking",
        resource_id=booking.id,
        actor_id=user.id,
        actor_role=actor_role,
        before_state={"status": from_status},
        after_state={"status": target_status, "reason": reason},
    )
    enqueue_outbox_event(
        db,
        aggregate_type="booking",
        aggregate_id=booking.id,
        event_type=f"booking.{target_status.lower()}",
        payload={"booking_id": str(booking.id), "from": from_status, "to": target_status},
    )
    db.commit()
    db.refresh(booking)
    return serialize_booking(db, booking)
