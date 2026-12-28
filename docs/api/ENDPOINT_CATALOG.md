# Crewline — Endpoint Catalog

| Prefix | Endpoints | Auth / Role |
| :--- | :--- | :--- |
| `/health` | `GET /live`, `GET /ready`, `GET /config` | Public |
| `/metrics` | `GET /metrics` | Internal / scraper |
| `/api/v1/auth` | `POST /register`, `POST /verify-email`, `POST /resend-verification`, `POST /login`, `POST /refresh`, `POST /logout`, `POST /logout-all`, `POST /forgot-password`, `POST /reset-password`, `POST /change-password` | Public (except logout/change-password) |
| `/api/v1/users` | `GET /me`, `PATCH /me`, `GET /me/sessions`, `DELETE /me/sessions/{id}`, `POST /me/deactivate` | Authenticated |
| `/api/v1/services` | `GET /categories`, `POST /categories`, `GET ""`, `POST ""`, `PATCH /{id}`, `GET /skills`, `POST /skills` | Read public, write `admin` |
| `/api/v1/professionals` | `GET /me`, `PUT /me`, `POST /me/skills`, `DELETE /me/skills/{id}`, `POST /me/services`, `DELETE /me/services/{id}`, `GET /me/verifications`, `POST /me/verifications/documents`, `GET /documents/{id}/download`, `GET ""`, `GET /{id}` | Public read (no exact home coords); mutations `professional`; download `owner` or `admin` |
| `/api/v1/locations` | `GET /service-areas`, `POST /service-areas`, `DELETE /service-areas/{id}`, `POST /distance` | Areas `professional`, distance public |
| `/api/v1/availability` | `GET /rules`, `POST /rules`, `DELETE /rules/{id}`, `GET /exceptions`, `POST /exceptions`, `DELETE /exceptions/{id}`, `GET /professionals/{id}` | Mutations `professional` |
| `/api/v1/matching` | `GET /search` (`service_id`, `lat`, `lng`, `radius_km`, `skill_ids[]`, `requested_start`, `requested_end`, `verified_only`, `require_availability`) | Public |
| `/api/v1/bookings` | `POST ""`, `GET /my`, `GET /{id}`, `POST /{id}/accept`, `POST /{id}/reject`, `POST /{id}/start`, `POST /{id}/complete`, `POST /{id}/cancel` | Scoped to participant / `admin` |
| `/api/v1/reviews` | `POST ""`, `GET /professionals/{id}`, `POST /{id}/response`, `POST /{id}/moderate` | Create `customer`, reply `professional`, moderate `admin` |
| `/api/v1/notifications` | `GET ""`, `GET /unread-count`, `POST /{id}/read`, `POST /read-all` | Owner |
| `/api/v1/disputes` | `POST ""`, `GET /my`, `GET ""` (`admin`), `POST /{id}/resolve` (`admin`) | Party / `admin` |
| `/api/v1/payments` | `GET /status`, `POST /intents` (503 until configured), `GET /my`, `GET /invoices/my` | Authenticated |
| `/api/v1/admin` | `GET /overview`, `GET /users`, `PATCH /users/{id}/status`, `GET /verifications`, `POST /verifications/{id}/decision`, `GET /bookings`, `GET /reviews`, `GET /audit-logs`, `GET /settings`, `PUT /settings/{key}` | `admin` only |
