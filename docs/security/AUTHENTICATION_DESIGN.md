# Authentication Design

1. **Registration (`POST /api/v1/auth/register`)**: Creates user in `PENDING_VERIFICATION`, hashes password with Argon2id, stores SHA-256 hash of single-use verification token (24 h TTL), writes `audit_logs` + `outbox_events`, sends verification email via SMTP (Mailpit locally).
2. **Email Verification (`POST /api/v1/auth/verify-email`)**: Row-locks token, verifies not consumed/expired, activates user (`ACTIVE`), consumes token.
3. **Login (`POST /api/v1/auth/login`)**: Equalizes timing with dummy Argon2id verify if email absent; checks `ACTIVE` status; creates `user_sessions` row + `refresh_tokens` family; returns short-lived JWT access token in body, `HttpOnly` refresh cookie (`Path=/api/v1/auth`), and `csrf_token` cookie/body.
4. **Refresh (`POST /api/v1/auth/refresh`)**: Requires refresh cookie + matching `X-CSRF-Token` header. Rotates token inside `SELECT ... FOR UPDATE`. Reusing any previously revoked token revokes the entire `family_id` and terminates the `user_session`.
5. **Logout / Logout All / Password Change / Reset**: Revokes session(s) and refresh tokens immediately in PostgreSQL; subsequent API requests with the still-unexpired JWT fail immediately because `get_current_user` verifies active `user_sessions`.
