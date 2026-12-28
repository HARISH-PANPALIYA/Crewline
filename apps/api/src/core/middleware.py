import time
import uuid

from fastapi import Request, Response
from starlette.middleware.base import BaseHTTPMiddleware, RequestResponseEndpoint

from apps.api.src.core.config import get_settings
from apps.api.src.core.logging import get_logger, request_id_var
from apps.api.src.core.metrics import HTTP_REQUEST_DURATION_SECONDS, HTTP_REQUESTS_TOTAL

logger = get_logger("http")


def _normalize_path(request: Request) -> str:
    route = request.scope.get("route")
    if route is not None and hasattr(route, "path"):
        return str(route.path)
    return request.url.path


class RequestContextMiddleware(BaseHTTPMiddleware):
    async def dispatch(self, request: Request, call_next: RequestResponseEndpoint) -> Response:
        incoming_id = request.headers.get("X-Request-ID")
        req_id = incoming_id[:64] if incoming_id else uuid.uuid4().hex
        token = request_id_var.set(req_id)
        start = time.perf_counter()
        settings = get_settings()
        try:
            response = await call_next(request)
            elapsed = time.perf_counter() - start
            path_label = _normalize_path(request)
            if settings.metrics_enabled and path_label != "/metrics":
                HTTP_REQUESTS_TOTAL.labels(
                    method=request.method, path=path_label, status=str(response.status_code)
                ).inc()
                HTTP_REQUEST_DURATION_SECONDS.labels(
                    method=request.method, path=path_label
                ).observe(elapsed)
            response.headers["X-Request-ID"] = req_id
            # Security headers
            response.headers["X-Content-Type-Options"] = "nosniff"
            response.headers["X-Frame-Options"] = "DENY"
            response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
            response.headers["Permissions-Policy"] = "geolocation=(self), camera=(), microphone=()"
            if settings.is_production:
                response.headers["Strict-Transport-Security"] = (
                    "max-age=63072000; includeSubDomains"
                )
            if path_label not in ("/health/live", "/metrics"):
                logger.info(
                    "http_request",
                    method=request.method,
                    path=request.url.path,
                    status=response.status_code,
                    duration_ms=round(elapsed * 1000, 2),
                )
            return response
        finally:
            request_id_var.reset(token)
