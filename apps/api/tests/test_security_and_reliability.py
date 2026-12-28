import pytest
from apps.api.src.core.config import Settings
from apps.api.src.core.errors import ValidationAppError
from apps.api.src.infrastructure.redis_client import RedisService
from apps.api.src.infrastructure.storage import LocalPrivateStorageBackend
from apps.api.tests.conftest import create_verified_user, login_headers
from pydantic import ValidationError


@pytest.mark.unit
def test_storage_sibling_prefix_traversal_blocked(tmp_path):
    root = tmp_path / "private"
    sibling = tmp_path / "private_evil"
    sibling.mkdir(parents=True)
    secret_file = sibling / "secret.pdf"
    secret_file.write_bytes(b"%PDF-1.7 secret")

    backend = LocalPrivateStorageBackend(str(root))
    with pytest.raises(ValidationAppError):
        backend.get_bytes("../private_evil/secret.pdf")
    with pytest.raises(ValidationAppError):
        backend.get_bytes("../../etc/passwd")


@pytest.mark.unit
def test_redis_unavailability_degrades_gracefully():
    svc = RedisService(url="redis://127.0.0.1:6399/0", enabled=True)
    assert svc.ping() is False
    assert svc.cache_get("ns", "k") is None
    svc.cache_set("ns", "k", {"a": 1}, ttl_seconds=10)
    svc.cache_delete("ns", "k")
    allowed, retry_after = svc.check_rate_limit("auth:login", "127.0.0.1", limit=10)
    assert allowed is True
    assert retry_after == 0


@pytest.mark.unit
def test_production_config_fails_fast_on_unsafe_defaults():
    with pytest.raises(ValidationError):
        Settings(
            app_env="production",
            app_debug=True,
            cookie_secure=True,
            jwt_secret_key="x" * 48,
            cors_origins=["https://app.example.com"],
        )
    with pytest.raises(ValidationError):
        Settings(
            app_env="production",
            app_debug=False,
            cookie_secure=False,
            jwt_secret_key="x" * 48,
            cors_origins=["https://app.example.com"],
        )
    with pytest.raises(ValidationError):
        Settings(
            app_env="production",
            app_debug=False,
            cookie_secure=True,
            jwt_secret_key="x" * 48,
            cors_origins=["http://localhost:3000"],
        )
    with pytest.raises(ValidationError):
        Settings(
            app_env="production",
            app_debug=False,
            cookie_secure=True,
            jwt_secret_key="REPLACE_WITH_SECURE_RANDOM_SECRET_AT_LEAST_32_CHARS",
            cors_origins=["https://app.example.com"],
        )


@pytest.mark.api
def test_cross_origin_refresh_blocked_and_admin_self_suspend_prevented(client, db_session):
    admin = create_verified_user(
        db_session, email="admin-sec@example.com", full_name="Sec Admin", role_code="admin"
    )
    login = client.post(
        "/api/v1/auth/login",
        json={"email": admin.email, "password": "StrongPass!123"},
    )
    assert login.status_code == 200
    csrf = login.json()["csrf_token"]

    # Cross-origin refresh request MUST be rejected
    bad_origin = client.post(
        "/api/v1/auth/refresh",
        headers={"X-CSRF-Token": csrf, "Origin": "https://attacker.example"},
    )
    assert bad_origin.status_code == 403
    assert bad_origin.json()["error"]["code"] == "invalid_origin"

    # Admin cannot suspend own account
    headers = login_headers(client, admin.email)
    self_susp = client.patch(
        f"/api/v1/admin/users/{admin.id}/status",
        json={"status": "SUSPENDED", "reason": "Accident"},
        headers=headers,
    )
    assert self_susp.status_code == 409
