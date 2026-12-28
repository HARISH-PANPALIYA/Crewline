from functools import lru_cache
from typing import Literal

from pydantic import Field, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        case_sensitive=False,
        extra="ignore",
    )

    # Brand & application metadata (rebrandable without touching business logic)
    app_name: str = "Crewline"
    app_tagline: str = "Verified local and skilled workforce marketplace"
    app_env: Literal["development", "testing", "staging", "production"] = "development"
    app_debug: bool = False
    app_public_url: str = "http://localhost:3000"
    api_public_url: str = "http://localhost:8000"
    api_v1_prefix: str = "/api/v1"
    support_email: str = "support@crewline.local"

    # Database
    database_url: str = "postgresql+psycopg://crewline:crewline@localhost:5432/crewline"
    test_database_url: str = "postgresql+psycopg://crewline:crewline@localhost:5432/crewline_test"
    db_pool_size: int = 5
    db_max_overflow: int = 5
    db_echo: bool = False

    # Redis & Celery
    redis_url: str = "redis://localhost:6379/0"
    redis_enabled: bool = True
    celery_broker_url: str = "redis://localhost:6379/1"
    celery_result_backend: str = "redis://localhost:6379/2"

    # Auth provider: "local" (built-in JWT/cookies, default for tests) or "supabase" (JWKS ES256)
    auth_provider: Literal["local", "supabase"] = "local"
    supabase_url: str | None = None
    supabase_publishable_key: str | None = None
    supabase_secret_key: str | None = None

    # Security & tokens
    jwt_secret_key: str = Field(min_length=32)
    jwt_algorithm: str = "HS256"
    access_token_expire_minutes: int = 15
    refresh_token_expire_days: int = 14
    email_verification_expire_hours: int = 24
    password_reset_expire_minutes: int = 60
    cookie_secure: bool = False
    cookie_samesite: Literal["lax", "strict", "none"] = "lax"
    cookie_domain: str | None = None
    cors_origins: list[str] = ["http://localhost:3000", "http://127.0.0.1:3000"]
    csrf_cookie_name: str = "crewline_csrf"
    refresh_cookie_name: str = "crewline_refresh"

    # Rate limiting
    rate_limit_enabled: bool = True
    auth_rate_limit_per_minute: int = 20
    api_rate_limit_per_minute: int = 120

    # Email
    email_backend: Literal["smtp", "console", "disabled"] = "smtp"
    smtp_host: str = "localhost"
    smtp_port: int = 1025
    smtp_user: str = ""
    smtp_password: str = ""
    smtp_use_tls: bool = False
    email_from: str = "no-reply@crewline.local"
    mailpit_api_url: str = "http://localhost:8025"

    # Storage (private verification documents)
    storage_backend: Literal["local", "s3"] = "local"
    local_storage_path: str = "./uploads/private"
    max_upload_size_bytes: int = 5 * 1024 * 1024
    s3_endpoint_url: str | None = None
    s3_bucket: str = "crewline-private"
    s3_access_key: str | None = None
    s3_secret_key: str | None = None
    s3_region: str = "us-east-1"

    # Payments (disabled by default until real provider credentials & rules exist)
    payments_enabled: bool = False
    payment_provider: Literal["none", "stripe", "razorpay"] = "none"
    payment_currency: str = "INR"
    payment_platform_fee_bps: int = 0

    # Observability
    log_level: str = "INFO"
    log_json: bool = False
    metrics_enabled: bool = True
    otel_enabled: bool = False

    @model_validator(mode="after")
    def validate_production_safety(self) -> "Settings":
        if self.app_env == "production":
            if self.app_debug:
                raise ValueError("APP_DEBUG must be false in production.")
            if not self.cookie_secure:
                raise ValueError("COOKIE_SECURE must be true in production.")
            if "REPLACE_WITH" in self.jwt_secret_key or "dev" in self.jwt_secret_key.lower():
                raise ValueError("JWT_SECRET_KEY must be replaced with a secure random value.")
            if any("localhost" in origin for origin in self.cors_origins):
                raise ValueError("CORS_ORIGINS must not contain localhost in production.")
        if self.payments_enabled and self.payment_provider == "none":
            raise ValueError("PAYMENT_PROVIDER must be configured when PAYMENTS_ENABLED=true.")
        return self

    @property
    def is_production(self) -> bool:
        return self.app_env == "production"

    @property
    def effective_cookie_domain(self) -> str | None:
        return self.cookie_domain or None


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    return Settings()  # type: ignore[call-arg]
