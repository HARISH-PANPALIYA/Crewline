import os
import shutil
import tempfile
from datetime import UTC, datetime

import pytest
from apps.api.src.core.config import get_settings
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, select, text
from sqlalchemy.orm import sessionmaker

# Ensure tests NEVER hit the development/production database or real uploads directory.
_env_settings = get_settings()
_TEST_STORAGE_DIR = tempfile.mkdtemp(prefix="crewline_test_uploads_")
os.environ["DATABASE_URL"] = _env_settings.test_database_url
os.environ["APP_ENV"] = "testing"
os.environ["EMAIL_BACKEND"] = "console"
os.environ["RATE_LIMIT_ENABLED"] = "false"
os.environ["LOCAL_STORAGE_PATH"] = _TEST_STORAGE_DIR
get_settings.cache_clear()

from apps.api.src.core.security import hash_password  # noqa: E402
from apps.api.src.infrastructure.db import get_db  # noqa: E402
from apps.api.src.main import create_app  # noqa: E402
from apps.api.src.modules.identity.models import Role, User, UserRole  # noqa: E402

TEST_ENGINE = create_engine(_env_settings.test_database_url, pool_pre_ping=True, future=True)
TestSessionLocal = sessionmaker(
    bind=TEST_ENGINE, autoflush=False, autocommit=False, expire_on_commit=False
)

MUTABLE_TABLES = [
    "review_responses",
    "reviews",
    "refunds",
    "payment_transactions",
    "invoices",
    "payment_records",
    "disputes",
    "booking_events",
    "booking_assignments",
    "booking_status_history",
    "idempotency_keys",
    "bookings",
    "availability_exceptions",
    "availability_rules",
    "service_areas",
    "professional_documents",
    "professional_verifications",
    "professional_services",
    "professional_skills",
    "professional_profiles",
    "service_requirements",
    "services",
    "skills",
    "service_categories",
    "notifications",
    "outbox_events",
    "audit_logs",
    "password_reset_tokens",
    "email_verifications",
    "refresh_tokens",
    "user_sessions",
    "user_roles",
    "users",
]


@pytest.fixture()
def db_session():
    session = TestSessionLocal()
    try:
        yield session
    finally:
        session.close()


@pytest.fixture(autouse=True)
def clean_tables():
    with TEST_ENGINE.begin() as conn:
        joined = ", ".join(MUTABLE_TABLES)
        conn.execute(text(f"TRUNCATE TABLE {joined} RESTART IDENTITY CASCADE"))
    yield


@pytest.fixture(scope="session", autouse=True)
def cleanup_test_storage():
    yield
    shutil.rmtree(_TEST_STORAGE_DIR, ignore_errors=True)


@pytest.fixture()
def client():
    app = create_app()

    def _override_get_db():
        session = TestSessionLocal()
        try:
            yield session
        finally:
            session.close()

    app.dependency_overrides[get_db] = _override_get_db
    with TestClient(app) as tc:
        yield tc
    app.dependency_overrides.clear()


def create_verified_user(
    db,
    *,
    email: str,
    password: str = "StrongPass!123",
    full_name: str = "Test User",
    role_code: str = "customer",
) -> User:
    role = db.execute(select(Role).where(Role.code == role_code)).scalar_one()
    user = User(
        email=email.lower(),
        password_hash=hash_password(password),
        full_name=full_name,
        status="ACTIVE",
        email_verified_at=datetime.now(UTC),
    )
    db.add(user)
    db.flush()
    db.add(UserRole(user_id=user.id, role_id=role.id))
    db.commit()
    db.refresh(user)
    return user


def login_headers(
    client: TestClient, email: str, password: str = "StrongPass!123"
) -> dict[str, str]:
    resp = client.post("/api/v1/auth/login", json={"email": email, "password": password})
    assert resp.status_code == 200, resp.text
    token = resp.json()["access_token"]
    return {"Authorization": f"Bearer {token}"}
