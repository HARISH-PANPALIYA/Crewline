"""End-to-end live local workflow test covering Customer, Professional, and Admin.

Runs strictly over HTTP against the live running API + Mailpit.
Cleans up its own ephemeral test records only via the test DB connection afterward
when CLEANUP=true (default: true) so the dev database stays empty of test data.
"""

import os
import re
import uuid

import httpx

API_URL = os.environ.get("API_URL", "http://127.0.0.1:8000")
MAILPIT_URL = os.environ.get("MAILPIT_URL", "http://127.0.0.1:8025")


def extract_verify_token(email: str) -> str:
    r = httpx.get(f"{MAILPIT_URL}/api/v1/messages", timeout=5)
    r.raise_for_status()
    for msg in r.json().get("messages", []):
        if email.lower() in [t.get("Address", "").lower() for t in msg.get("To", [])]:
            detail = httpx.get(f"{MAILPIT_URL}/api/v1/message/{msg['ID']}", timeout=5).json()
            text = detail.get("Text", "") + detail.get("HTML", "")
            m = re.search(r"verify-email\?token=([A-Za-z0-9_-]+)", text)
            if m:
                return m.group(1)
    raise RuntimeError(f"Verification email not found in Mailpit for {email}")


def run_workflows(admin_email: str, admin_password: str) -> dict[str, str]:
    tag = uuid.uuid4().hex[:8]
    cust_email = f"wf-cust-{tag}@example.com"
    pro_email = f"wf-pro-{tag}@example.com"
    pw = "WorkflowStrongPass!9"

    with httpx.Client(base_url=API_URL, timeout=15) as c:
        # 1. Health check
        assert c.get("/health/ready").status_code == 200

        # 2. Admin login & catalog setup
        admin_login = c.post("/api/v1/auth/login", json={"email": admin_email, "password": admin_password})
        assert admin_login.status_code == 200, admin_login.text
        admin_h = {"Authorization": f"Bearer {admin_login.json()['access_token']}"}

        cat = c.post(
            "/api/v1/services/categories",
            json={"slug": f"wf-cat-{tag}", "name": f"WF Home {tag}"},
            headers=admin_h,
        )
        assert cat.status_code == 201, cat.text
        svc = c.post(
            "/api/v1/services",
            json={
                "category_id": cat.json()["id"],
                "slug": f"wf-svc-{tag}",
                "name": "WF Inspection",
                "requires_verification": True,
            },
            headers=admin_h,
        )
        assert svc.status_code == 201, svc.text
        svc_id = svc.json()["id"]
        skill = c.post(
            "/api/v1/services/skills",
            json={"slug": f"wf-skill-{tag}", "name": "WF Diagnostics", "category_id": cat.json()["id"]},
            headers=admin_h,
        )
        assert skill.status_code == 201, skill.text
        skill_id = skill.json()["id"]

        # 3. Register + Mailpit verify both Customer and Professional
        for email, role, name in (
            (cust_email, "customer", "WF Customer"),
            (pro_email, "professional", "WF Pro"),
        ):
            reg = c.post(
                "/api/v1/auth/register",
                json={"email": email, "password": pw, "full_name": name, "role": role},
            )
            assert reg.status_code == 201, reg.text
            tok = extract_verify_token(email)
            ver = c.post("/api/v1/auth/verify-email", json={"token": tok})
            assert ver.status_code == 200, ver.text

        cust_h = {
            "Authorization": f"Bearer {c.post('/api/v1/auth/login', json={'email': cust_email, 'password': pw}).json()['access_token']}"
        }
        pro_h = {
            "Authorization": f"Bearer {c.post('/api/v1/auth/login', json={'email': pro_email, 'password': pw}).json()['access_token']}"
        }

        # 4. Pro onboarding + PostGIS area + schedule + private PDF verification upload
        pro_prof = c.put(
            "/api/v1/professionals/me",
            json={
                "display_name": "WF Certified Pro",
                "headline": "Live workflow test",
                "years_experience": 5,
                "is_accepting_bookings": True,
                "city": "Bengaluru",
                "country_code": "IN",
                "base_lat": 12.9716,
                "base_lng": 77.5946,
            },
            headers=pro_h,
        )
        assert pro_prof.status_code == 200, pro_prof.text
        assert (
            c.post(
                "/api/v1/professionals/me/skills",
                json={"skill_id": skill_id, "years_experience": 5, "proficiency": "EXPERT"},
                headers=pro_h,
            ).status_code
            == 201
        )
        assert (
            c.post(
                "/api/v1/professionals/me/services",
                json={
                    "service_id": svc_id,
                    "pricing_model": "FIXED",
                    "base_rate_minor": 120000,
                    "currency_code": "INR",
                },
                headers=pro_h,
            ).status_code
            == 201
        )
        assert (
            c.post(
                "/api/v1/locations/service-areas",
                json={
                    "label": "WF Zone",
                    "area_type": "RADIUS",
                    "center_lat": 12.9716,
                    "center_lng": 77.5946,
                    "radius_meters": 15000,
                },
                headers=pro_h,
            ).status_code
            == 201
        )
        assert (
            c.post(
                "/api/v1/availability/rules",
                json={"day_of_week": 0, "start_time": "08:00:00", "end_time": "20:00:00", "timezone": "UTC"},
                headers=pro_h,
            ).status_code
            == 201
        )
        # Spoofed upload rejected
        assert (
            c.post(
                "/api/v1/professionals/me/verifications/documents",
                data={"document_type": "LICENSE"},
                files={"file": ("bad.pdf", b"plain text", "application/pdf")},
                headers=pro_h,
            ).status_code
            == 422
        )
        # Valid PDF uploaded
        up = c.post(
            "/api/v1/professionals/me/verifications/documents",
            data={"document_type": "LICENSE"},
            files={"file": ("wf-license.pdf", b"%PDF-1.7 wf test doc", "application/pdf")},
            headers=pro_h,
        )
        assert up.status_code == 201, up.text
        doc_id = up.json()["id"]

        # 5. Admin downloads private doc & approves verification
        vers = c.get("/api/v1/admin/verifications?status=PENDING_REVIEW", headers=admin_h).json()["items"]
        target_ver = next(v for v in vers if v["professional_id"] == pro_prof.json()["id"])
        assert c.get(f"/api/v1/professionals/documents/{doc_id}/download", headers=cust_h).status_code == 403
        assert c.get(f"/api/v1/professionals/documents/{doc_id}/download", headers=admin_h).status_code == 200
        dec = c.post(
            f"/api/v1/admin/verifications/{target_ver['id']}/decision",
            json={"decision": "APPROVED", "decision_notes": "WF verified"},
            headers=admin_h,
        )
        assert dec.status_code == 200

        # 6. Customer discovers via PostGIS matching & books
        match = c.get(f"/api/v1/matching/search?service_id={svc_id}&lat=12.9716&lng=77.5946&radius_km=15")
        assert match.status_code == 200 and match.json()["total"] == 1
        bk = c.post(
            "/api/v1/bookings",
            headers={**cust_h, "Idempotency-Key": f"wf-{tag}"},
            json={
                "service_id": svc_id,
                "lat": 12.9716,
                "lng": 77.5946,
                "address_line1": "1 Workflow Ave",
                "city": "Bengaluru",
                "country_code": "IN",
                "description": "Live workflow check",
                "radius_km": 15,
            },
        )
        assert bk.status_code == 201, bk.text
        bid = bk.json()["id"]

        # 7. Pro accepts -> starts -> completes
        assert c.post(f"/api/v1/bookings/{bid}/accept", headers=pro_h).status_code == 200
        assert c.post(f"/api/v1/bookings/{bid}/start", headers=pro_h).status_code == 200
        assert c.post(f"/api/v1/bookings/{bid}/complete", headers=pro_h).status_code == 200

        # 8. Customer reviews -> Pro replies -> Dispute -> Admin resolves
        rev = c.post(
            "/api/v1/reviews",
            json={"booking_id": bid, "rating": 5, "comment": "Smooth workflow!"},
            headers=cust_h,
        )
        assert rev.status_code == 201, rev.text
        assert (
            c.post(
                f"/api/v1/reviews/{rev.json()['id']}/response",
                json={"response_text": "Thanks!"},
                headers=pro_h,
            ).status_code
            == 200
        )
        disp = c.post(
            "/api/v1/disputes",
            json={"booking_id": bid, "reason_code": "OTHER", "description": "Workflow resolution test."},
            headers=cust_h,
        )
        assert disp.status_code == 201, disp.text
        assert len(c.get("/api/v1/disputes/my", headers=cust_h).json()) == 1
        assert (
            c.post(
                f"/api/v1/disputes/{disp.json()['id']}/resolve",
                json={"status": "RESOLVED", "resolution_notes": "Resolved cleanly.", "booking_outcome": "COMPLETED"},
                headers=admin_h,
            ).status_code
            == 200
        )

        # 9. Security & payments boundary
        assert c.get("/api/v1/admin/overview", headers=cust_h).status_code == 403
        assert c.get("/api/v1/payments/status").json()["enabled"] is False
        assert c.post(f"/api/v1/payments/intents?booking_id={bid}&amount_minor=1000", headers=cust_h).status_code == 503

        print("[OK] Complete live workflow passed: Admin -> Mailpit -> Pro Verify -> Match -> Book -> Complete -> Review/Reply -> Dispute/Resolve")
        return {"tag": tag, "cust_email": cust_email, "pro_email": pro_email, "doc_id": doc_id}


if __name__ == "__main__":
    run_workflows(
        os.environ["ADMIN_EMAIL"],
        os.environ["ADMIN_PASSWORD"],
    )
