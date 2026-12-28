from contextlib import asynccontextmanager

from fastapi import FastAPI, Response
from fastapi.middleware.cors import CORSMiddleware
from prometheus_client import CONTENT_TYPE_LATEST, generate_latest

from apps.api.src.core.config import get_settings
from apps.api.src.core.errors import register_exception_handlers
from apps.api.src.core.logging import configure_logging, get_logger
from apps.api.src.core.middleware import RequestContextMiddleware
from apps.api.src.infrastructure.db import check_database_health
from apps.api.src.infrastructure.redis_client import get_redis
from apps.api.src.modules.admin.analytics import analytics_router as admin_analytics_router
from apps.api.src.modules.admin.routes import router as admin_router
from apps.api.src.modules.availability.routes import router as availability_router
from apps.api.src.modules.bookings.routes import router as bookings_router
from apps.api.src.modules.catalog.routes import router as catalog_router
from apps.api.src.modules.disputes.routes import router as disputes_router
from apps.api.src.modules.identity.routes import router as auth_router
from apps.api.src.modules.locations.routes import router as locations_router
from apps.api.src.modules.matching.routes import router as matching_router
from apps.api.src.modules.notifications.service import router as notifications_router
from apps.api.src.modules.payments.routes import router as payments_router
from apps.api.src.modules.professionals.routes import router as professionals_router
from apps.api.src.modules.reviews.routes import router as reviews_router
from apps.api.src.modules.users.routes import router as users_router

logger = get_logger("main")


@asynccontextmanager
async def lifespan(app: FastAPI):
    settings = get_settings()
    configure_logging(log_level=settings.log_level, json_logs=settings.log_json)
    logger.info("crewline_api_starting", env=settings.app_env, app_name=settings.app_name)
    yield
    logger.info("crewline_api_stopping")


def create_app() -> FastAPI:
    settings = get_settings()
    app = FastAPI(
        title=f"{settings.app_name} API",
        description=settings.app_tagline,
        version="0.1.0",
        docs_url="/docs" if not settings.is_production else None,
        redoc_url="/redoc" if not settings.is_production else None,
        openapi_url="/openapi.json" if not settings.is_production else None,
        lifespan=lifespan,
    )

    app.add_middleware(RequestContextMiddleware)
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origins,
        allow_credentials=True,
        allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
        allow_headers=[
            "Authorization",
            "Content-Type",
            "X-CSRF-Token",
            "Idempotency-Key",
            "X-Request-ID",
        ],
    )

    register_exception_handlers(app)

    @app.get("/health/live", tags=["Health"])
    def health_live() -> dict[str, str]:
        return {"status": "ok", "service": settings.app_name}

    @app.get("/health/ready", tags=["Health"])
    def health_ready(response: Response) -> dict[str, object]:
        db_status: dict[str, object]
        try:
            db_status = check_database_health()
        except Exception as exc:
            response.status_code = 503
            return {"status": "degraded", "database": {"status": "error", "error": str(exc)[:120]}}
        redis_ok = get_redis().ping()
        return {
            "status": "ok",
            "database": db_status,
            "redis": "ok" if redis_ok else "unavailable",
        }

    @app.get("/health/config", tags=["Health"])
    def public_config() -> dict[str, object]:
        return {
            "app_name": settings.app_name,
            "tagline": settings.app_tagline,
            "default_currency": settings.payment_currency,
            "payments_enabled": settings.payments_enabled,
            "support_email": settings.support_email,
        }

    if settings.metrics_enabled:

        @app.get("/metrics", include_in_schema=False)
        def metrics() -> Response:
            return Response(content=generate_latest(), media_type=CONTENT_TYPE_LATEST)

    prefix = settings.api_v1_prefix
    for r in (
        auth_router,
        users_router,
        catalog_router,
        professionals_router,
        locations_router,
        availability_router,
        matching_router,
        bookings_router,
        reviews_router,
        notifications_router,
        payments_router,
        disputes_router,
        admin_router,
        admin_analytics_router,
    ):
        app.include_router(r, prefix=prefix)

    return app


app = create_app()
