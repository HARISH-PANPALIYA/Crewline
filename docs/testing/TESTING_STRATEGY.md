# Testing Strategy

- **Unit tests (`pytest -m unit`)**: Password hashing/policy, JWT roundtrip, upload magic-bytes & path traversal, normalized matching score calculations, booking state machine transitions.
- **API & Auth tests (`pytest -m api`)**: Health probes, registration, duplicate email protection, email verification replay rejection, login cookies, CSRF double-submit enforcement, refresh rotation, **token reuse family revocation**, password reset, RBAC boundaries, audit log redaction.
- **Integration tests (`pytest -m integration`)**: Executed against isolated `crewline_test` PostgreSQL 17 + PostGIS 3.5 database — never production or dev data. Covers catalog, pro onboarding, PostGIS radius/skill matching, unverified exclusion, empty sets, idempotency replay/conflict, cross-user authorization, **concurrent double-accept race condition (`ThreadPoolExecutor`)**, reviews, disputes, payment boundary, and Admin overview counts.
- **Independent Live-API scripts (`scripts/`)**: `test_live_api.py` (live HTTP + Mailpit email token extraction) and `benchmark_api.py` (real latency percentiles).
- **Frontend checks**: `npm run typecheck` (`tsc --noEmit`) and `npm run build` (Next.js production build).
- **CI**: GitHub Actions workflow at `.github/workflows/ci.yml` running migrations, Ruff, Pytest (with PostGIS & Redis service containers), and Next.js build.
