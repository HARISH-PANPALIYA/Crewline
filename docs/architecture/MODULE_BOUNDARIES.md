# Module Boundaries & Dependency Rules

Each module under `apps/api/src/modules/` owns its database tables, schemas, policies, exceptions, services, and API routes.

## Domain Module Inventory

| # | Module | Owned Tables | Public Responsibilities | Depends On (via Service Interfaces) |
| :- | :--- | :--- | :--- | :--- |
| 1 | `identity` | `users`, `roles`, `user_roles`, `user_sessions`, `refresh_tokens`, `email_verifications`, `password_reset_tokens` | Registration, login, token lifecycle, session revocation, password reset, email verification, RBAC | `audit`, `notifications` (via outbox) |
| 2 | `users` | (reads/updates profile fields on `users` via identity interface or `user_profiles`) | User self-profile, preferences, account deactivation requests | `identity`, `audit` |
| 3 | `catalog` | `service_categories`, `services`, `skills`, `service_requirements` | Taxonomy CRUD (Admin), public browsing of categories/services/skills | `audit` |
| 4 | `professionals` | `professional_profiles`, `professional_skills`, `professional_services`, `professional_documents`, `professional_verifications` | Onboarding, profile management, skills/services attachment, verification submission | `identity`, `catalog`, `locations`, `audit` |
| 5 | `locations` | `service_areas` (and coordinate validation helpers) | PostGIS geography helpers, service area CRUD, spatial validation, radius checks | (pure domain + PostGIS) |
| 6 | `availability` | `availability_rules`, `availability_exceptions` | Recurring weekly windows, time-off blocks, availability slot evaluation | `professionals` |
| 7 | `matching` | (read-only projections + reads `system_settings` weights) | Candidate generation (PostGIS + SQL), normalized ranking, tie-breaking | `professionals`, `catalog`, `locations`, `availability`, `reviews` |
| 8 | `bookings` | `bookings`, `booking_status_history`, `booking_assignments`, `booking_events`, `idempotency_keys` | Booking creation, state machine transitions, locking, cancellation, history | `identity`, `professionals`, `catalog`, `locations`, `availability`, `matching`, `audit` (via outbox) |
| 9 | `reviews` | `reviews`, `review_responses` | Review creation (completed bookings only), rating aggregates, pro responses, moderation | `bookings`, `professionals`, `audit` |
| 10 | `notifications` | `notifications`, `outbox_events` | In-app notification store, outbox persistence/relay, email dispatch tasks | `identity` (email lookup) |
| 11 | `payments` | `payment_records`, `payment_transactions`, `refunds`, `invoices` | Payment intents, webhook verification, ledger entries, refunds (Phase 7, provider-gated) | `bookings`, `identity`, `audit` |
| 12 | `disputes` | `disputes` | Raise/track/resolve booking disputes, evidence links | `bookings`, `audit`, `notifications` (via outbox) |
| 13 | `admin` | `system_settings` | Admin consoles: user suspension, verification queue actions, catalog orchestration, rule config | `identity`, `professionals`, `catalog`, `bookings`, `disputes`, `reviews`, `audit` |
| 14 | `audit` | `audit_logs` | Append-only audit event recording and read-only Admin query API | (leaf infrastructure-adjacent module) |

## Dependency Enforcement Rules

1. **No direct cross-module repository imports.** Module A must call Module B's service interface (or consume an event), never import `modules.B.repositories.*`.
2. **No circular imports.** `identity`, `catalog`, `locations`, and `audit` sit at the lower layer; `matching`, `bookings`, `disputes`, and `admin` sit at the upper orchestration layer.
3. **Single table ownership.** Only the owning module writes to a table. Read-only cross-module projections (e.g., `matching` querying indexed PostGIS columns) are explicitly documented here and encapsulated inside the owning or dedicated query service.
4. **Policies live next to modules.** Resource-level authorization checks (`booking_policy.py`, `professional_policy.py`) live inside their module's `policies/` folder — never buried only in frontend code or ad-hoc route `if` blocks.
5. **Events decouple side effects.** Notifications and analytics listen via `outbox_events` so core transactions stay fast and resilient.

## Standard Internal Module Layout

```text
modules/<name>/
├── __init__.py          # Public exports only (service, schemas, router)
├── api/
│   ├── routes.py
│   └── dependencies.py
├── schemas/
│   ├── request.py
│   └── response.py
├── models/              # SQLAlchemy ORM models owned by this module
├── services/            # Business logic & transaction boundaries
├── repositories/        # Parameterized SQLAlchemy/PostGIS data access
├── policies/            # Resource-level authorization rules
├── exceptions.py        # Domain exceptions mapped to HTTP error codes
└── tests/
```
*(Pragmatic rule: omit empty subdirectories when a small module does not need them yet.)*
