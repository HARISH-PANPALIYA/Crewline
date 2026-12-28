# Crewline — API Conventions

- **Base prefix:** `/api/v1/` (health probes live at `/health/live`, `/health/ready`, `/health/config`, Prometheus metrics at `/metrics`).
- **Format:** JSON UTF-8; ISO-8601 UTC timestamps (`Z`/`+00:00`); UUID v4 identifiers; integer minor units for money (`BIGINT`) + ISO-4217 currency codes.
- **Error Envelope:**
  ```json
  {
    "error": {
      "code": "string_machine_code",
      "message": "Human readable summary.",
      "details": null,
      "request_id": "hex-correlation-id"
    }
  }
  ```
- **Pagination:** `?page=1&page_size=20` returning `{ items, total, page, page_size, total_pages }`.
- **Idempotency:** `POST /api/v1/bookings` accepts `Idempotency-Key` header (24 h TTL). Replaying identical payload returns the original response; reusing a key with a different payload returns `409 idempotency_key_conflict`.
- **Correlation:** Every request accepts/emits `X-Request-ID`.
- **OpenAPI:** Interactive Swagger UI at `http://localhost:8000/docs` (disabled in `APP_ENV=production`).
