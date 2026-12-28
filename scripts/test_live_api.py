"""Independent live-API smoke & email verification script.

Communicates exclusively over HTTP with the running FastAPI server and Mailpit.
Does NOT write directly to the database or bypass API validation.

Usage:
    D:\\Crewline\\.venv\\Scripts\\python.exe scripts/test_live_api.py
"""

import os
import re
import uuid

import httpx

API_URL = os.environ.get("API_URL", "http://localhost:8000")
MAILPIT_URL = os.environ.get("MAILPIT_URL", "http://localhost:8025")


def extract_verify_token_from_mailpit(email: str) -> str:
    resp = httpx.get(f"{MAILPIT_URL}/api/v1/messages", timeout=5)
    resp.raise_for_status()
    messages = resp.json().get("messages", [])
    for msg in messages:
        recipients = [r.get("Address", "").lower() for r in msg.get("To", [])]
        if email.lower() in recipients:
            detail = httpx.get(f"{MAILPIT_URL}/api/v1/message/{msg['ID']}", timeout=5)
            detail.raise_for_status()
            body = detail.json().get("Text", "") + detail.json().get("HTML", "")
            match = re.search(r"verify-email\?token=([A-Za-z0-9_-]+)", body)
            if match:
                return match.group(1)
    raise RuntimeError(f"No verification email found in Mailpit for {email}")


def main() -> int:
    email = f"smoke-{uuid.uuid4().hex[:8]}@example.com"
    password = "SmokeTestPassword!9"
    with httpx.Client(base_url=API_URL, timeout=10) as client:
        # 1. Health probes
        assert client.get("/health/live").status_code == 200
        ready = client.get("/health/ready")
        assert ready.status_code == 200, ready.text
        print("[OK] Health ready:", ready.json())

        # 2. Register via live API
        reg = client.post(
            "/api/v1/auth/register",
            json={
                "email": email,
                "password": password,
                "full_name": "Smoke Test Customer",
                "role": "customer",
            },
        )
        assert reg.status_code == 201, reg.text
        print("[OK] Registered:", email)

        # 3. Verify email via real Mailpit capture
        token = extract_verify_token_from_mailpit(email)
        ver = client.post("/api/v1/auth/verify-email", json={"token": token})
        assert ver.status_code == 200, ver.text
        print("[OK] Email verified via Mailpit token.")

        # 4. Login + refresh + RBAC denial + logout
        login = client.post("/api/v1/auth/login", json={"email": email, "password": password})
        assert login.status_code == 200, login.text
        data = login.json()
        access = data["access_token"]
        csrf = data["csrf_token"]
        headers = {"Authorization": f"Bearer {access}"}

        me = client.get("/api/v1/users/me", headers=headers)
        assert me.status_code == 200 and me.json()["email"] == email

        denied = client.get("/api/v1/admin/overview", headers=headers)
        assert denied.status_code == 403
        print("[OK] RBAC boundary enforced (customer -> /admin/overview = 403).")

        refreshed = client.post("/api/v1/auth/refresh", headers={"X-CSRF-Token": csrf})
        assert refreshed.status_code == 200, refreshed.text
        new_headers = {"Authorization": f"Bearer {refreshed.json()['access_token']}"}
        print("[OK] Refresh cookie rotated with CSRF double-submit.")

        # 5. Payments honest boundary
        pay = client.get("/api/v1/payments/status")
        assert pay.status_code == 200 and pay.json()["enabled"] is False
        print("[OK] Payments status honestly reports disabled.")

        # 6. Logout
        lo = client.post("/api/v1/auth/logout", headers=new_headers)
        assert lo.status_code == 200
        assert client.get("/api/v1/users/me", headers=new_headers).status_code == 401
        print("[OK] Logout revoked session immediately.")

    print("ALL LIVE API CHECKS PASSED.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
