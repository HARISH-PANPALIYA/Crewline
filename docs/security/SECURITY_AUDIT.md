# Crewline — Application Security Audit

**Audit Date:** 2026-12-28  
**Scope:** Full backend API (`apps/api`), background worker (`apps/worker`), database schema & migrations (`database/`), frontend client (`apps/web`), Docker & CI configs, and Python dependency tree.

---

## 1. Dependency Vulnerability Remediation (`pip-audit`)

- **Before:** `14` advisories in `2` packages (`starlette 0.48.0` pulled transitively by `fastapi 0.116.2`; `pytest 8.4.2` advisory `PYSEC-2026-1845` / `CVE-2025-71176`).
- **Action Taken (no suppressions used):**
  - Updated [pyproject.toml](../../pyproject.toml) to `fastapi>=0.130.0,<1.0`, `starlette>=1.3.1,<2.0`, and `pytest>=9.0.3,<10.0`.
  - Installed versions verified: **`fastapi 0.169.1`**, **`starlette 1.11.2`**, **`pytest 9.2.0`**.
  - `python -m pip check` → **`No broken requirements found.`**
- **After:** `python -m pip_audit` → **`No known vulnerabilities found`** (`crewline-api` local editable package skipped because it is not published on PyPI).

---

## 2. Control-by-Control Review

| Security Domain | Implementation & Review Result | Findings / Remediations |
| :--- | :--- | :--- |
| **Authentication & Sessions** | Argon2id (`64 MiB`), 15-min JWT access token (memory only), opaque SHA-256 hashed refresh token in `HttpOnly; SameSite=Lax` cookie, DB session verified on every request, timing equalization dummy hash on unknown email. | **Pass.** Logout, logout-all, password reset/change, and admin suspension revoke sessions immediately. |
| **Refresh Token Rotation & Reuse** | `SELECT ... FOR UPDATE` on `refresh_tokens`; rotating writes `replaced_by_id` and `revoked_at`; presenting a previously revoked token revokes the entire `family_id` and `user_session`. | **Pass** (verified by `test_register_verify_login_refresh_reuse_detection_and_logout`). |
| **CSRF Protection** | Refresh endpoint requires double-submit `X-CSRF-Token` cookie/header matched with `hmac.compare_digest`. Bearer-token endpoints are immune to browser CSRF. | **Hardened:** Added `Origin` header allowlist verification against `CORS_ORIGINS` on `POST /api/v1/auth/refresh` (covered by test). |
| **RBAC & Resource Authorization** | `require_roles()` + module-level ownership checks (`booking_policy`, document ownership, review/reply ownership, dispute party check). | **Fixed earlier:** Professional sidebar no longer links to `/customer/notifications`. **Hardened:** Admin cannot self-suspend (`409 Conflict`). |
| **File Upload & Private Storage** | Magic-byte MIME inspection (PDF/JPEG/PNG/WebP), 5 MB cap, sanitized display name, UUID object key, private directory/bucket, RBAC-gated download + audit log. | **Fixed (High):** `LocalPrivateStorageBackend._resolve_safe()` switched from `str.startswith()` (vulnerable to sibling prefix bypass like `private_evil`) to `Path.is_relative_to()` (covered by unit test). **Hardened:** `Content-Disposition` filename re-sanitized before emitting header. |
| **Rate Limiting** | Redis-backed fixed-window counters on auth routes (`AUTH_RATE_LIMIT_PER_MINUTE=20`). | **Pass.** Degrades gracefully (fail-open with warning) if Redis is unreachable (covered by unit test). Production should also add reverse-proxy/WAF rate limiting. |
| **SQL Injection & Validation** | Parameterized SQLAlchemy ORM and bound `text()` parameters across all modules including PostGIS queries; Pydantic v2 strict validation; `ipaddress.ip_address()` check before inserting `INET`. | **Pass.** Zero string interpolation in SQL. |
| **Secret Management** | `.env` gitignored; random local secrets; startup validator fails fast in `APP_ENV=production` if `APP_DEBUG=true`, `COOKIE_SECURE=false`, weak/placeholder `JWT_SECRET_KEY`, or `localhost` in `CORS_ORIGINS`. | **Pass** (covered by unit test). |
| **Admin Privilege Escalation** | `RegisterRequest.role` strictly constrained to `Literal["customer", "professional"]`. Initial admin provisioned only via `scripts/create_admin.py` using ephemeral env vars. | **Pass.** Zero self-registration path to `admin`. |
| **Booking Concurrency & Txn Safety** | Row-level `SELECT ... FOR UPDATE` on accept/reject/transitions; partial unique index `uq_booking_single_accepted_assignment`; `Idempotency-Key` with SHA-256 request hash check. | **Hardened:** Added `IntegrityError` rollback + replay handler in `create_booking()` for simultaneous duplicate `Idempotency-Key` submissions. **Fixed earlier:** Added `db.flush()` in `expire_stale_offers()`. |

---

## 3. Frontend Dependency Audit (`npm audit`) & Container Scanning

- **Before:** `3` vulnerabilities (`1` moderate, `2` high): `zod <4.6.6` (`GHSA-mrhx-c7xc-m3w5`) and `postcss <=8.5.22` bundled transitively by `next 15.5.31`.
- **Action Taken (no suppressions used):** Upgraded to **`next@16.5.3`** and **`zod@4.6.7`** in `apps/web/package.json` and `package-lock.json`.
- **After:**
  - `npm audit` → **`found 0 vulnerabilities`**.
  - `npm run typecheck` + `npm run build` (Turbopack) → **PASSED** (`30/30` routes + dynamic `/professionals/[id]`).
- **Container Scanning (CI):** Added **`container-security`** job to [.github/workflows/ci.yml](../../.github/workflows/ci.yml) using `aquasecurity/trivy-action@0.30.0` (fails on fixable `HIGH`/`CRITICAL` CVEs) plus `pip_audit` and `npm audit --audit-level=high` gates.

## 4. Residual Risks & External Items
- **No production WAF/CDN yet:** Required at edge before public launch.
- **Trivy image scan not yet executed remotely:** Configured in `.github/workflows/ci.yml`; runs once pushed to a GitHub remote.
- **Cookie `Secure` flag:** Intentionally `false` for local HTTP development; strictly enforced `true` when `APP_ENV=production`.
- **Single-node local storage:** Must switch to private S3/R2/MinIO (`STORAGE_BACKEND=s3`) before multi-instance production deployment.
