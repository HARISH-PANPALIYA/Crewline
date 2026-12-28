from datetime import UTC, datetime, timedelta

from celery import Celery
from sqlalchemy import select

from apps.api.src.core.config import get_settings
from apps.api.src.core.logging import configure_logging, get_logger
from apps.api.src.core.metrics import OUTBOX_EVENTS_DISPATCHED
from apps.api.src.infrastructure.db import db_session_scope
from apps.api.src.infrastructure.email import send_email
from apps.api.src.modules.bookings.models import Booking, BookingAssignment, BookingStatusHistory
from apps.api.src.modules.notifications.models import OutboxEvent

settings = get_settings()
configure_logging(log_level=settings.log_level, json_logs=settings.log_json)
logger = get_logger("worker")

celery_app = Celery(
    "crewline",
    broker=settings.celery_broker_url,
    backend=settings.celery_result_backend,
)

celery_app.conf.update(
    task_serializer="json",
    accept_content=["json"],
    result_serializer="json",
    timezone="UTC",
    enable_utc=True,
    task_acks_late=True,
    worker_prefetch_multiplier=1,
    beat_schedule={
        "relay-outbox-every-30s": {
            "task": "crewline.relay_outbox",
            "schedule": 30.0,
        },
        "expire-stale-offers-every-5m": {
            "task": "crewline.expire_stale_offers",
            "schedule": 300.0,
        },
    },
)


@celery_app.task(
    name="crewline.send_email_task",
    bind=True,
    max_retries=3,
    default_retry_delay=15,
)
def send_email_task(
    self, to_email: str, subject: str, text_body: str, html_body: str | None = None
):
    ok = send_email(to_email=to_email, subject=subject, text_body=text_body, html_body=html_body)
    if not ok:
        raise self.retry(countdown=min(300, 15 * (2**self.request.retries)))
    return {"sent": True, "to": to_email}


@celery_app.task(name="crewline.relay_outbox")
def relay_outbox_events(batch_size: int = 50) -> dict[str, int]:
    """Claim pending outbox events safely with SKIP LOCKED and mark dispatched."""
    now = datetime.now(UTC)
    dispatched = 0
    failed = 0
    with db_session_scope() as db:
        events = (
            db.execute(
                select(OutboxEvent)
                .where(OutboxEvent.status == "PENDING", OutboxEvent.next_attempt_at <= now)
                .order_by(OutboxEvent.created_at.asc())
                .limit(batch_size)
                .with_for_update(skip_locked=True)
            )
            .scalars()
            .all()
        )
        for ev in events:
            try:
                logger.info(
                    "outbox_event_relayed",
                    event_type=ev.event_type,
                    aggregate_id=str(ev.aggregate_id),
                )
                ev.status = "DISPATCHED"
                ev.dispatched_at = now
                OUTBOX_EVENTS_DISPATCHED.labels(event_type=ev.event_type, status="dispatched").inc()
                dispatched += 1
            except Exception as exc:
                ev.attempts += 1
                ev.last_error = str(exc)[:500]
                if ev.attempts >= 5:
                    ev.status = "FAILED"
                    OUTBOX_EVENTS_DISPATCHED.labels(event_type=ev.event_type, status="failed").inc()
                    failed += 1
                else:
                    ev.next_attempt_at = now + timedelta(seconds=30 * (2**ev.attempts))
    return {"dispatched": dispatched, "failed": failed}


@celery_app.task(name="crewline.expire_stale_offers")
def expire_stale_offers() -> dict[str, int]:
    """Expire unanswered booking offers past their expires_at timestamp."""
    now = datetime.now(UTC)
    expired_assignments = 0
    expired_bookings = 0
    with db_session_scope() as db:
        stale = (
            db.execute(
                select(BookingAssignment)
                .where(
                    BookingAssignment.status == "OFFERED",
                    BookingAssignment.expires_at.is_not(None),
                    BookingAssignment.expires_at < now,
                )
                .with_for_update(skip_locked=True)
            )
            .scalars()
            .all()
        )
        affected_booking_ids = set()
        for a in stale:
            a.status = "EXPIRED"
            a.responded_at = now
            affected_booking_ids.add(a.booking_id)
            expired_assignments += 1

        # Ensure updated assignment statuses are visible to the open_left query (autoflush=False).
        db.flush()

        for bid in affected_booking_ids:
            open_left = db.execute(
                select(BookingAssignment.id).where(
                    BookingAssignment.booking_id == bid, BookingAssignment.status == "OFFERED"
                )
            ).first()
            if open_left is None:
                booking = db.execute(
                    select(Booking).where(Booking.id == bid).with_for_update()
                ).scalar_one_or_none()
                if booking is not None and booking.status == "OFFERED":
                    booking.status = "EXPIRED"
                    booking.version += 1
                    db.add(
                        BookingStatusHistory(
                            booking_id=booking.id,
                            from_status="OFFERED",
                            to_status="EXPIRED",
                            changed_by=None,
                            reason="Offer window elapsed without acceptance",
                            metadata_json={},
                        )
                    )
                    expired_bookings += 1
    return {"expired_assignments": expired_assignments, "expired_bookings": expired_bookings}
