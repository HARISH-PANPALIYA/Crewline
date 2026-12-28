# Critical Data Flows

## 1. Registration & Email Verification

```mermaid
sequenceDiagram
    participant C as Web Client
    participant A as FastAPI (identity)
    participant DB as PostgreSQL
    participant O as Outbox Relay / Celery
    participant M as Mailpit / SMTP

    C->>A: POST /api/v1/auth/register
    A->>A: Validate payload, hash password (Argon2id)
    A->>DB: TXN: Insert user (PENDING_VERIFICATION) + role + email_verification (hashed token) + outbox_event + audit_log
    DB-->>A: Commit
    A-->>C: 201 Created (no sensitive tokens returned)
    O->>DB: Poll pending outbox_events (FOR UPDATE SKIP LOCKED)
    O->>M: Send verification email with raw token link
    O->>DB: Mark outbox_event dispatched
    C->>A: POST /api/v1/auth/verify-email (token)
    A->>DB: TXN: Verify token hash & expiry, mark user ACTIVE, consume token
    A-->>C: 200 OK
```

## 2. Refresh Token Rotation & Reuse Detection

1. Browser submits `POST /api/v1/auth/refresh` with `HttpOnly` refresh cookie + `X-CSRF-Token` header.
2. API hashes the incoming cookie token (SHA-256) and looks up `refresh_tokens` inside a transaction (`SELECT ... FOR UPDATE`).
3. **If valid & unrevoked & unexpired:** mark old token `revoked_at`, insert new token in the same `family_id`, issue new short-lived JWT access token in body and new cookie.
4. **If already revoked (`revoked_at IS NOT NULL`):** possible token theft! Immediately revoke ALL tokens in `family_id` and mark the `user_session` revoked, log a security `audit_log` event, and return `401`.

## 3. Geospatial Service Discovery & Matching

1. Customer sends `GET /api/v1/matching/search` with `service_id`, optional `skill_ids`, `lat`, `lng`, `radius_km`, and optional `requested_start`/`requested_end`.
2. Matching service validates coordinates (`-90 ≤ lat ≤ 90`, `-180 ≤ lng ≤ 180`), loads configurable weights from `system_settings` (cached in Redis with TTL).
3. **Stage 1 (SQL + PostGIS):** Filter active users, verified (or configured verification tier) professionals offering `service_id`, whose `service_areas` intersect/cover the customer point within `radius_km` (using `ST_DWithin` on `GEOGRAPHY` with `GIST` index), excluding conflicting `availability_exceptions` / active bookings.
4. **Stage 2 (Scoring):** Compute normalized `[0, 1]` sub-scores (skill overlap, inverse distance, availability fit, Bayesian-safe rating, experience, verification bonus), multiply by weights, sort descending with deterministic tie-breakers (`distance_m ASC`, `completed_bookings DESC`, `professional_id ASC`).
5. Return paginated results with honest empty list when no candidates match.

## 4. Transactional Booking Creation & State Transitions

1. Customer posts `POST /api/v1/bookings` with `Idempotency-Key` header.
2. Inside one DB transaction:
   - Check `idempotency_keys` for `(user_id, endpoint, key)`; if already completed, replay stored response safely.
   - Verify service exists, location valid, and (if direct request) professional is eligible & available.
   - Lock relevant booking/slot check, insert `bookings` (`REQUESTED`), `booking_status_history` (`NULL → REQUESTED`), `booking_events`, and `outbox_events`.
   - Persist idempotency record and commit.
3. Subsequent transitions (`MATCHING`, `OFFERED`, `ACCEPTED`, `IN_PROGRESS`, `COMPLETED`, `REJECTED`, `CANCELLED`, `EXPIRED`, `DISPUTED`):
   - Load booking with `SELECT ... FOR UPDATE`.
   - Enforce `booking_policy` (who is calling and whether they own/are assigned to the booking).
   - Validate edge against explicit transition matrix.
   - Update status, append `booking_status_history`, write `outbox_events`, and commit.

## 5. Verification Document Upload (Private Storage)

1. Authenticated Professional requests upload via API (`POST /api/v1/professionals/me/documents`).
2. API validates file extension, magic bytes/MIME type, and max size limit (never trusts client filename or `Content-Type` alone).
3. Generates random UUID object key in private bucket (`verification-docs/<professional_id>/<uuid>.<ext>`).
4. Saves metadata row in `professional_documents` and `professional_verifications` (`PENDING_REVIEW`).
5. Administrators view documents only via short-lived (e.g., 5-minute) presigned URLs after RBAC + audit log entry.
