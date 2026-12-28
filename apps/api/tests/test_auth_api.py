import pytest
from apps.api.src.core.config import get_settings
from apps.api.src.modules.audit.models import AuditLog
from apps.api.src.modules.identity.models import EmailVerification, PasswordResetToken, User
from apps.api.tests.conftest import create_verified_user, login_headers
from sqlalchemy import select


@pytest.mark.api
def test_health_endpoints(client):
    live = client.get("/health/live")
    assert live.status_code == 200
    assert live.json()["status"] == "ok"

    ready = client.get("/health/ready")
    assert ready.status_code == 200
    assert ready.json()["database"]["status"] == "ok"
    assert "3.5" in ready.json()["database"]["postgis"]


@pytest.mark.api
def test_register_verify_login_refresh_reuse_detection_and_logout(client, db_session):
    # 1. Register customer
    reg = client.post(
        "/api/v1/auth/register",
        json={
            "email": "Alice.Customer@Example.com",
            "password": "StrongPassword!1",
            "full_name": "Alice Customer",
            "role": "customer",
        },
    )
    assert reg.status_code == 201, reg.text
    assert reg.json()["status"] == "PENDING_VERIFICATION"
    assert "password" not in reg.text
    assert "password_hash" not in reg.text

    # 2. Case-insensitive duplicate blocked
    dup = client.post(
        "/api/v1/auth/register",
        json={
            "email": "alice.customer@example.com",
            "password": "StrongPassword!1",
            "full_name": "Alice Clone",
            "role": "customer",
        },
    )
    assert dup.status_code == 409

    # 3. Cannot login before verification
    unver = client.post(
        "/api/v1/auth/login",
        json={"email": "alice.customer@example.com", "password": "StrongPassword!1"},
    )
    assert unver.status_code == 403
    assert unver.json()["error"]["code"] == "email_not_verified"

    # 4. Verify email using real DB verification token record (simulating email link click)
    user = db_session.execute(
        select(User).where(User.email == "alice.customer@example.com")
    ).scalar_one()
    ev = db_session.execute(
        select(EmailVerification).where(EmailVerification.user_id == user.id)
    ).scalar_one()
    # Replace token hash with known test token to verify end-to-end endpoint behavior
    from apps.api.src.core.security import hash_token

    raw_verify_tok = "known-test-verify-token-1234567890"
    ev.token_hash = hash_token(raw_verify_tok)
    db_session.commit()

    verify = client.post("/api/v1/auth/verify-email", json={"token": raw_verify_tok})
    assert verify.status_code == 200
    assert verify.json()["status"] == "ACTIVE"

    # Replaying used verification token fails
    replay = client.post("/api/v1/auth/verify-email", json={"token": raw_verify_tok})
    assert replay.status_code == 422

    # 5. Login succeeds, sets HttpOnly refresh + CSRF cookies
    login = client.post(
        "/api/v1/auth/login",
        json={"email": "alice.customer@example.com", "password": "StrongPassword!1"},
    )
    assert login.status_code == 200, login.text
    body = login.json()
    settings = get_settings()
    old_refresh = client.cookies.get(settings.refresh_cookie_name)
    csrf_tok = body["csrf_token"]
    assert old_refresh

    # 6. Refresh WITHOUT CSRF header must be blocked (403)
    bad_csrf = client.post("/api/v1/auth/refresh")
    assert bad_csrf.status_code == 403

    # 7. Refresh WITH valid CSRF header rotates token
    refreshed = client.post("/api/v1/auth/refresh", headers={"X-CSRF-Token": csrf_tok})
    assert refreshed.status_code == 200, refreshed.text
    new_access = refreshed.json()["access_token"]
    new_csrf = refreshed.json()["csrf_token"]

    # 8. Reuse of old revoked refresh token MUST revoke entire session family!
    client.cookies.set(settings.refresh_cookie_name, old_refresh, path="/api/v1/auth")
    client.cookies.set(settings.csrf_cookie_name, new_csrf, path="/")
    reused = client.post("/api/v1/auth/refresh", headers={"X-CSRF-Token": new_csrf})
    assert reused.status_code == 401
    assert reused.json()["error"]["code"] == "token_reuse_detected"

    # Access token from the compromised session is now immediately dead
    me_dead = client.get("/api/v1/users/me", headers={"Authorization": f"Bearer {new_access}"})
    assert me_dead.status_code == 401

    # 9. Audit logs contain zero secrets
    audits = db_session.execute(select(AuditLog)).scalars().all()
    assert len(audits) >= 3
    for a in audits:
        serialized = str(a.after_state or "") + str(a.before_state or "")
        assert "StrongPassword!1" not in serialized


@pytest.mark.api
def test_password_reset_and_rbac(client, db_session):
    from apps.api.src.core.security import hash_token

    customer = create_verified_user(db_session, email="cust@example.com", role_code="customer")
    headers = login_headers(client, customer.email)

    # Customer cannot access Admin endpoints or mutate catalog
    assert client.get("/api/v1/admin/overview", headers=headers).status_code == 403
    assert (
        client.post(
            "/api/v1/services/categories",
            json={"slug": "hack", "name": "Hack"},
            headers=headers,
        ).status_code
        == 403
    )

    # Request reset
    fp = client.post("/api/v1/auth/forgot-password", json={"email": customer.email})
    assert fp.status_code == 200
    prt = db_session.execute(
        select(PasswordResetToken).where(PasswordResetToken.user_id == customer.id)
    ).scalar_one()
    raw_reset = "test-reset-token-abcdef1234567890"
    prt.token_hash = hash_token(raw_reset)
    db_session.commit()

    rp = client.post(
        "/api/v1/auth/reset-password",
        json={"token": raw_reset, "new_password": "BrandNewPassword!9"},
    )
    assert rp.status_code == 200

    # Old session revoked
    assert client.get("/api/v1/users/me", headers=headers).status_code == 401
    # New password works
    new_headers = login_headers(client, customer.email, "BrandNewPassword!9")
    assert client.get("/api/v1/users/me", headers=new_headers).status_code == 200
