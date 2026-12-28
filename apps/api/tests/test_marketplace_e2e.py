import concurrent.futures
from datetime import UTC, datetime, timedelta

import pytest
from apps.api.src.infrastructure.db import get_db
from apps.api.src.main import create_app
from apps.api.tests.conftest import TestSessionLocal, create_verified_user, login_headers
from fastapi.testclient import TestClient


@pytest.mark.integration
def test_full_marketplace_lifecycle_postgis_matching_concurrency_and_boundaries(client, db_session):
    # --- 1. Bootstrap accounts ---
    admin = create_verified_user(
        db_session, email="admin@example.com", full_name="Admin One", role_code="admin"
    )
    cust1 = create_verified_user(
        db_session, email="cust1@example.com", full_name="Customer One", role_code="customer"
    )
    cust2 = create_verified_user(
        db_session, email="cust2@example.com", full_name="Customer Two", role_code="customer"
    )
    pro1 = create_verified_user(
        db_session, email="pro1@example.com", full_name="Pro Near", role_code="professional"
    )
    pro2 = create_verified_user(
        db_session, email="pro2@example.com", full_name="Pro Far", role_code="professional"
    )
    pro_unver = create_verified_user(
        db_session, email="pro3@example.com", full_name="Pro Unverified", role_code="professional"
    )

    admin_h = login_headers(client, admin.email)
    cust1_h = login_headers(client, cust1.email)
    cust2_h = login_headers(client, cust2.email)
    pro1_h = login_headers(client, pro1.email)
    pro2_h = login_headers(client, pro2.email)
    pro3_h = login_headers(client, pro_unver.email)

    # --- 2. Admin creates catalog ---
    cat = client.post(
        "/api/v1/services/categories",
        json={"slug": "electrical", "name": "Electrical"},
        headers=admin_h,
    )
    assert cat.status_code == 201, cat.text
    svc = client.post(
        "/api/v1/services",
        json={
            "category_id": cat.json()["id"],
            "slug": "panel-inspection",
            "name": "Electrical Panel Inspection",
            "requires_verification": True,
            "default_duration_minutes": 90,
        },
        headers=admin_h,
    )
    assert svc.status_code == 201, svc.text
    service_id = svc.json()["id"]

    skill1 = client.post(
        "/api/v1/services/skills",
        json={
            "slug": "breaker-testing",
            "name": "Breaker Testing",
            "category_id": cat.json()["id"],
        },
        headers=admin_h,
    )
    skill2 = client.post(
        "/api/v1/services/skills",
        json={
            "slug": "thermal-imaging",
            "name": "Thermal Imaging",
            "category_id": cat.json()["id"],
        },
        headers=admin_h,
    )
    s1_id, s2_id = skill1.json()["id"], skill2.json()["id"]

    # --- 3. Setup Professionals with PostGIS areas & availability ---
    # Coordinates around Bengaluru (12.9716, 77.5946)
    def setup_pro(h, name, lat, lng, radius_m, skills, years):
        p = client.put(
            "/api/v1/professionals/me",
            json={
                "display_name": name,
                "headline": "Licensed electrician",
                "years_experience": years,
                "is_accepting_bookings": True,
                "city": "Bengaluru",
                "country_code": "IN",
                "base_lat": lat,
                "base_lng": lng,
            },
            headers=h,
        )
        assert p.status_code == 200, p.text
        for sid in skills:
            r = client.post(
                "/api/v1/professionals/me/skills",
                json={"skill_id": sid, "years_experience": years, "proficiency": "EXPERT"},
                headers=h,
            )
            assert r.status_code == 201
        r = client.post(
            "/api/v1/professionals/me/services",
            json={
                "service_id": service_id,
                "pricing_model": "FIXED",
                "base_rate_minor": 150000,
                "currency_code": "INR",
            },
            headers=h,
        )
        assert r.status_code == 201
        area = client.post(
            "/api/v1/locations/service-areas",
            json={
                "label": "Primary Zone",
                "area_type": "RADIUS",
                "center_lat": lat,
                "center_lng": lng,
                "radius_meters": radius_m,
            },
            headers=h,
        )
        assert area.status_code == 201
        # Available every day 08:00-20:00 UTC
        for dow in range(7):
            ar = client.post(
                "/api/v1/availability/rules",
                json={
                    "day_of_week": dow,
                    "start_time": "08:00:00",
                    "end_time": "20:00:00",
                    "timezone": "UTC",
                },
                headers=h,
            )
            assert ar.status_code == 201
        return p.json()["id"]

    pro1_id = setup_pro(
        pro1_h, "Near Master Electrician", 12.9720, 77.5950, 15000, [s1_id, s2_id], 9
    )
    pro2_id = setup_pro(pro2_h, "Midtown Electrician", 12.9900, 77.6100, 20000, [s1_id], 4)
    setup_pro(pro3_h, "Unverified Electrician", 12.9716, 77.5946, 15000, [s1_id, s2_id], 10)

    # Reject spoofed upload
    spoof = client.post(
        "/api/v1/professionals/me/verifications/documents",
        data={"document_type": "LICENSE"},
        files={"file": ("fake.pdf", b"not actually a pdf", "application/pdf")},
        headers=pro1_h,
    )
    assert spoof.status_code == 422

    # Valid PDF upload for pro1 and pro2
    for h in (pro1_h, pro2_h):
        up = client.post(
            "/api/v1/professionals/me/verifications/documents",
            data={"document_type": "LICENSE"},
            files={"file": ("license.pdf", b"%PDF-1.7 valid license bytes", "application/pdf")},
            headers=h,
        )
        assert up.status_code == 201, up.text

    # Unrelated pro cannot download pro1's private document
    ver_list = client.get("/api/v1/admin/verifications?status=PENDING_REVIEW", headers=admin_h)
    assert ver_list.status_code == 200
    assert ver_list.json()["total"] == 2
    first_doc_id = ver_list.json()["items"][0]["documents"][0]["id"]
    assert (
        client.get(
            f"/api/v1/professionals/documents/{first_doc_id}/download", headers=pro3_h
        ).status_code
        == 403
    )
    assert (
        client.get(
            f"/api/v1/professionals/documents/{first_doc_id}/download", headers=admin_h
        ).status_code
        == 200
    )

    # Admin approves pro1 and pro2 (leaving pro3 unverified)
    for item in ver_list.json()["items"]:
        dec = client.post(
            f"/api/v1/admin/verifications/{item['id']}/decision",
            json={"decision": "APPROVED", "decision_notes": "License verified."},
            headers=admin_h,
        )
        assert dec.status_code == 200

    # --- 4. PostGIS Matching Engine Tests ---
    match = client.get(
        f"/api/v1/matching/search?service_id={service_id}&lat=12.9716&lng=77.5946&radius_km=15&skill_ids={s1_id}&skill_ids={s2_id}"
    )
    assert match.status_code == 200, match.text
    items = match.json()["items"]
    # Unverified pro3 MUST be excluded!
    assert len(items) == 2
    assert items[0]["professional_id"] == pro1_id
    assert items[1]["professional_id"] == pro2_id
    assert items[0]["match_score"] > items[1]["match_score"]

    # Empty set outside coverage (Mumbai coordinates)
    empty = client.get(
        f"/api/v1/matching/search?service_id={service_id}&lat=19.0760&lng=72.8777&radius_km=10"
    )
    assert empty.status_code == 200
    assert empty.json()["items"] == []
    assert empty.json()["total"] == 0

    # --- 5. Booking Creation with Idempotency & Cross-User Isolation ---
    start_dt = (datetime.now(UTC) + timedelta(days=2)).replace(
        hour=10, minute=0, second=0, microsecond=0
    )
    end_dt = start_dt + timedelta(hours=2)
    booking_payload = {
        "service_id": service_id,
        "lat": 12.9716,
        "lng": 77.5946,
        "address_line1": "100 MG Road",
        "city": "Bengaluru",
        "country_code": "IN",
        "scheduled_start": start_dt.isoformat(),
        "scheduled_end": end_dt.isoformat(),
        "description": "Inspect main distribution board",
        "radius_km": 15,
    }
    b1 = client.post(
        "/api/v1/bookings",
        json=booking_payload,
        headers={**cust1_h, "Idempotency-Key": "bk-idem-001"},
    )
    assert b1.status_code == 201, b1.text
    assert b1.json()["status"] == "OFFERED"
    assert len(b1.json()["assignments"]) == 2
    booking_id = b1.json()["id"]

    # Replaying identical key returns same booking
    b1_dup = client.post(
        "/api/v1/bookings",
        json=booking_payload,
        headers={**cust1_h, "Idempotency-Key": "bk-idem-001"},
    )
    assert b1_dup.status_code == 201
    assert b1_dup.json()["id"] == booking_id

    # Reusing key with DIFFERENT payload returns 409
    bad_idem = client.post(
        "/api/v1/bookings",
        json={**booking_payload, "address_line1": "999 Other Street"},
        headers={**cust1_h, "Idempotency-Key": "bk-idem-001"},
    )
    assert bad_idem.status_code == 409

    # Unrelated customer & unrelated pro CANNOT view or mutate booking
    assert client.get(f"/api/v1/bookings/{booking_id}", headers=cust2_h).status_code == 403
    assert client.get(f"/api/v1/bookings/{booking_id}", headers=pro3_h).status_code == 403

    # --- 6. Concurrent Double-Accept Race Protection (SELECT ... FOR UPDATE) ---
    app = create_app()

    def _override_db():
        s = TestSessionLocal()
        try:
            yield s
        finally:
            s.close()

    app.dependency_overrides[get_db] = _override_db

    def attempt_accept(hdrs):
        with TestClient(app) as tc:
            return tc.post(f"/api/v1/bookings/{booking_id}/accept", headers=hdrs).status_code

    with concurrent.futures.ThreadPoolExecutor(max_workers=2) as pool:
        results = list(pool.map(attempt_accept, [pro1_h, pro2_h]))

    assert sorted(results) in ([200, 403], [200, 409]), f"Expected single winner, got {results}"
    winner_h = pro1_h if results[0] == 200 else pro2_h
    winner_id = pro1_id if results[0] == 200 else pro2_id

    # --- 7. Complete Booking & Review Flow ---
    assert (
        client.post(f"/api/v1/bookings/{booking_id}/complete", headers=winner_h).status_code == 409
    )
    assert client.post(f"/api/v1/bookings/{booking_id}/start", headers=winner_h).status_code == 200
    assert (
        client.post(f"/api/v1/bookings/{booking_id}/complete", headers=winner_h).status_code == 200
    )

    rev = client.post(
        "/api/v1/reviews",
        json={"booking_id": booking_id, "rating": 5, "comment": "Thorough and punctual."},
        headers=cust1_h,
    )
    assert rev.status_code == 201, rev.text
    review_id = rev.json()["id"]

    # Duplicate review rejected
    assert (
        client.post(
            "/api/v1/reviews",
            json={"booking_id": booking_id, "rating": 4},
            headers=cust1_h,
        ).status_code
        == 409
    )
    # Winner can respond
    reply = client.post(
        f"/api/v1/reviews/{review_id}/response",
        json={"response_text": "Thank you for the booking!"},
        headers=winner_h,
    )
    assert reply.status_code == 200

    pro_after = client.get(f"/api/v1/professionals/{winner_id}").json()
    assert pro_after["average_rating"] == 5.0
    assert pro_after["completed_booking_count"] == 1
    # Exact coordinates MUST NOT leak publicly
    assert pro_after["base_lat"] is None
    assert pro_after["base_lng"] is None

    # --- 8. Dispute & Admin Moderation & Payments Boundary ---
    disp = client.post(
        "/api/v1/disputes",
        json={
            "booking_id": booking_id,
            "reason_code": "QUALITY_ISSUE",
            "description": "Follow-up clarification requested on breaker panel note.",
        },
        headers=cust1_h,
    )
    assert disp.status_code == 201, disp.text
    res_disp = client.post(
        f"/api/v1/disputes/{disp.json()['id']}/resolve",
        json={
            "status": "RESOLVED",
            "resolution_notes": "Clarification provided by professional.",
            "booking_outcome": "COMPLETED",
        },
        headers=admin_h,
    )
    assert res_disp.status_code == 200

    # Payment boundary stays honestly disabled
    pay_status = client.get("/api/v1/payments/status")
    assert pay_status.status_code == 200
    assert pay_status.json()["enabled"] is False
    pay_intent = client.post(
        f"/api/v1/payments/intents?booking_id={booking_id}&amount_minor=150000",
        headers=cust1_h,
    )
    assert pay_intent.status_code == 503
    assert pay_intent.json()["error"]["code"] == "payments_not_configured"

    # Admin overview reports real counts
    overview = client.get("/api/v1/admin/overview", headers=admin_h).json()
    assert overview["total_users"] == 6
    assert overview["verified_professionals"] == 2
    assert overview["total_bookings"] == 1
    assert overview["total_reviews"] == 1
    assert overview["open_disputes"] == 0
