# Threat Model (STRIDE Summary)

| Threat | Mitigation Implemented |
| :--- | :--- |
| **Spoofing (stolen/replayed tokens)** | Short 15-min JWTs, opaque SHA-256 hashed rotating refresh tokens, **reuse detection revoking entire session family**, immediate DB session revocation on logout/suspension/password reset. |
| **CSRF on cookie refresh** | `SameSite=Lax` cookie + required `X-CSRF-Token` double-submit header verified in constant time (`hmac.compare_digest`). |
| **Tampering (booking race / illegal state)** | Server-enforced state transition matrix + `SELECT ... FOR UPDATE` row locks + `uq_booking_single_accepted_assignment` partial unique index + `Idempotency-Key` payload hash check. |
| **Information Disclosure** | Exact professional `base_location` omitted from public endpoints; verification docs served only to owner or `admin`; distances rounded to 100 m; internal stack traces never returned to clients; OpenAPI disabled in production. |
| **Elevation of Privilege** | Backend RBAC (`require_roles`) + resource-level ownership checks (`booking_policy`, document ownership); admin role cannot be self-registered. |
| **Malicious File Uploads** | Magic-byte validation rejects spoofed extensions; path traversal blocked via `.resolve()` root prefix check; size capped before disk write. |
| **Brute Force / DoS** | Redis-backed per-IP fixed-window rate limiting on auth routes (graceful fail-open if Redis unreachable); strict pagination limits (`max 100`). |
| **Repudiation** | Append-only `audit_logs` and `booking_status_history` recording actor, role, IP (validated via `ipaddress`), correlation ID, and state diff. |

> **Open Production Hardening Items (External/Infra):** Configure WAF/CDN rate limiting, TLS certificates via Caddy/Nginx, managed PostgreSQL encrypted backups, secret manager (Vault/cloud KMS), and dependency vulnerability remediation process (`pip-audit`, `npm audit`).
