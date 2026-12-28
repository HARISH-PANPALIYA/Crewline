from datetime import UTC, datetime, timedelta

import pytest
from apps.api.src.modules.bookings.models import Booking, BookingAssignment
from apps.api.src.modules.notifications.models import OutboxEvent
from apps.api.tests.conftest import TestSessionLocal, create_verified_user, login_headers
from sqlalchemy import select


@pytest.mark.integration
def test_polygon_area_exceptions_admin_suspension_and_worker_tasks(client, db_session, monkeypatch):
    admin = create_verified_user(
        db_session, email="admin-w@example.com", full_name="Admin W", role_code="admin"
    )
    cust = create_verified_user(
        db_session, email="cust-w@example.com", full_name="Cust W", role_code="customer"
    )
    pro = create_verified_user(
        db_session, email="pro-w@example.com", full_name="Pro W", role_code="professional"
    )
    admin_h = login_headers(client, admin.email)
    cust_h = login_headers(client, cust.email)
    pro_h = login_headers(client, pro.email)

    # Create & update catalog service
    cat = client.post(
        "/api/v1/services/categories",
        json={"slug": "plumbing", "name": "Plumbing"},
        headers=admin_h,
    )
    assert cat.status_code == 201
    svc = client.post(
        "/api/v1/services",
        json={
            "category_id": cat.json()["id"],
            "slug": "leak-repair",
            "name": "Leak Repair",
            "requires_verification": False,
        },
        headers=admin_h,
    )
    assert svc.status_code == 201
    service_id = svc.json()["id"]

    patched = client.patch(
        f"/api/v1/services/{service_id}",
        json={"default_duration_minutes": 120},
        headers=admin_h,
    )
    assert patched.status_code == 200
    assert patched.json()["default_duration_minutes"] == 120

    # Professional profile + POLYGON service area covering central Bengaluru
    p = client.put(
        "/api/v1/professionals/me",
        json={
            "display_name": "Polygon Plumber",
            "headline": "Emergency plumbing",
            "years_experience": 6,
            "is_accepting_bookings": True,
            "city": "Bengaluru",
            "country_code": "IN",
            "base_lat": 12.9716,
            "base_lng": 77.5946,
        },
        headers=pro_h,
    )
    assert p.status_code == 200
    client.post(
        "/api/v1/professionals/me/services",
        json={
            "service_id": service_id,
            "pricing_model": "HOURLY",
            "base_rate_minor": 80000,
            "currency_code": "INR",
        },
        headers=pro_h,
    )
    poly = client.post(
        "/api/v1/locations/service-areas",
        json={
            "label": "Central Polygon",
            "area_type": "POLYGON",
            "polygon_coordinates": [
                [77.55, 12.94],
                [77.65, 12.94],
                [77.65, 13.02],
                [77.55, 13.02],
            ],
        },
        headers=pro_h,
    )
    assert poly.status_code == 201, poly.text

    for dow in range(7):
        client.post(
            "/api/v1/availability/rules",
            json={
                "day_of_week": dow,
                "start_time": "08:00:00",
                "end_time": "20:00:00",
                "timezone": "UTC",
            },
            headers=pro_h,
        )

    # Inside polygon matches
    target_start = (datetime.now(UTC) + timedelta(days=3)).replace(
        hour=10, minute=0, second=0, microsecond=0
    )
    target_end = target_start + timedelta(hours=2)
    m_ok = client.get(
        f"/api/v1/matching/search?service_id={service_id}&lat=12.9716&lng=77.5946&radius_km=25"
        f"&requested_start={target_start.isoformat().replace('+', '%2B')}"
        f"&requested_end={target_end.isoformat().replace('+', '%2B')}&require_availability=true"
    )
    assert m_ok.status_code == 200
    assert m_ok.json()["total"] == 1

    # Add UNAVAILABLE exception blocking that exact window -> excluded!
    exc = client.post(
        "/api/v1/availability/exceptions",
        json={
            "starts_at": target_start.isoformat(),
            "ends_at": target_end.isoformat(),
            "exception_type": "UNAVAILABLE",
            "reason": "Scheduled maintenance",
        },
        headers=pro_h,
    )
    assert exc.status_code == 201
    m_blocked = client.get(
        f"/api/v1/matching/search?service_id={service_id}&lat=12.9716&lng=77.5946&radius_km=25"
        f"&requested_start={target_start.isoformat().replace('+', '%2B')}"
        f"&requested_end={target_end.isoformat().replace('+', '%2B')}&require_availability=true"
    )
    assert m_blocked.status_code == 200
    assert m_blocked.json()["total"] == 0

    # Create booking for a non-blocked window & verify admin bookings endpoint
    b = client.post(
        "/api/v1/bookings",
        json={
            "service_id": service_id,
            "lat": 12.9716,
            "lng": 77.5946,
            "address_line1": "12 Residency Road",
            "city": "Bengaluru",
            "description": "Kitchen sink leak",
            "radius_km": 20,
        },
        headers=cust_h,
    )
    assert b.status_code == 201
    booking_id = b.json()["id"]

    adm_bookings = client.get("/api/v1/admin/bookings?status=OFFERED", headers=admin_h)
    assert adm_bookings.status_code == 200
    assert adm_bookings.json()["total"] == 1

    # Test Celery worker tasks directly against TestSessionLocal
    from contextlib import contextmanager

    from apps.worker.src import celery_app as worker_mod

    @contextmanager
    def _test_scope():
        s = TestSessionLocal()
        try:
            yield s
            s.commit()
        except Exception:
            s.rollback()
            raise
        finally:
            s.close()

    monkeypatch.setattr(worker_mod, "db_session_scope", _test_scope)

    # 1. Relay pending outbox events
    relay_res = worker_mod.relay_outbox_events()
    assert relay_res["dispatched"] >= 1
    assert relay_res["failed"] == 0
    pending_left = db_session.execute(
        select(OutboxEvent).where(OutboxEvent.status == "PENDING")
    ).scalars().all()
    assert pending_left == []

    # 2. Force assignment expires_at into the past and verify expiration job
    assign = db_session.execute(
        select(BookingAssignment).where(BookingAssignment.booking_id == booking_id)
    ).scalar_one()
    assign.expires_at = datetime.now(UTC) - timedelta(minutes=5)
    db_session.commit()

    exp_res = worker_mod.expire_stale_offers()
    assert exp_res["expired_assignments"] == 1
    assert exp_res["expired_bookings"] == 1
    db_session.expire_all()
    refreshed_b = db_session.execute(select(Booking).where(Booking.id == booking_id)).scalar_one()
    assert refreshed_b.status == "EXPIRED"

    # Admin suspends customer -> active session immediately revoked
    susp = client.patch(
        f"/api/v1/admin/users/{cust.id}/status",
        json={"status": "SUSPENDED", "reason": "Policy test"},
        headers=admin_h,
    )
    assert susp.status_code == 200
    assert client.get("/api/v1/users/me", headers=cust_h).status_code == 401
