# Security Policy

- **Secrets:** Stored strictly in environment variables (`.env` gitignored). Production config validation refuses startup if `JWT_SECRET_KEY` is weak/placeholder, `APP_DEBUG=true`, `COOKIE_SECURE=false`, or `CORS_ORIGINS` contains `localhost`.
- **Passwords:** Hashed with **Argon2id** (`argon2-cffi`, 64 MiB memory cost). Minimum 10 characters with upper, lower, and digit.
- **Sessions & Cookies:** Short-lived JWT access token in memory only (never `localStorage`); opaque refresh token stored SHA-256 hashed in PostgreSQL, delivered in `HttpOnly; SameSite=Lax` cookie (`Secure` in production); double-submit `X-CSRF-Token` enforced on refresh.
- **Uploads:** Magic-byte MIME inspection (PDF/JPEG/PNG/WebP), 5 MB default cap, sanitized display filenames, random UUID storage keys, private non-public storage directory/bucket, RBAC-gated download endpoint with audit logging.
- **SQL Injection:** Parameterized SQLAlchemy ORM and `text()` bound parameters everywhere — zero string interpolation.
- **Sensitive Data Redaction:** `structlog` processor and `audit_logs` scrubber redact passwords, hashes, tokens, authorization headers, cookies, and secrets.
- **HTTP Headers:** `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`, `Permissions-Policy`, and `Strict-Transport-Security` in production.
- **Least Privilege:** Container Dockerfiles run as non-root users (`crewline` UID 10001, `nextjs`).
