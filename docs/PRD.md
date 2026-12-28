# Crewline — Product Requirements Document (PRD)

**Status:** Draft (Pending Stakeholder Sign-Off on Open Decisions)  
**Version:** 0.1.0  
**Last Updated:** 2026-12-28

> Brand identity note: "Crewline" is a working project name. Application name, tagline, metadata, support contacts, and legal entity details must be sourced from centralized configuration (`apps/api/src/core/config.py` and `apps/web/src/config/brand.ts`) so rebranding requires zero changes to business logic.

---

## 1. Product Vision & Objective

Crewline is a commercial workforce service marketplace connecting customers who need skilled services with verified professionals who can fulfill them reliably. It manages the complete service transaction lifecycle: discovery, matching, booking, execution tracking, completion, review, and platform governance.

### Non-Goals (Initial Release)
- No microservices, Kubernetes, Kafka, or Elasticsearch.
- No fabricated/demo marketplace data in production (all empty states are designed honestly).
- No claims of "AI-powered matching" — matching is a transparent, deterministic, configurable weighted scoring engine.
- No live real-money payment processing until a provider sandbox integration, legal review, and webhook verification pass are completed.

---

## 2. User Roles & Distinct Experiences

Roles are enforced strictly on the backend via RBAC + resource-level authorization policies. Each role receives a distinct application experience and information architecture — not a single dashboard with toggled sidebar links.

| Role | Primary Goals | Core Experience |
| :--- | :--- | :--- |
| **Customer** | Discover reliable professionals, request services, track work, leave honest reviews | Editorial public discovery, geospatial search, profile views, booking request & tracking timeline, history, settings |
| **Professional** | Showcase verified skills, define coverage & availability, accept/reject work, fulfill jobs, track earnings | Operational intake queue, profile/skills/service-area editor, availability schedule, active job board, review responses, earnings ledger (when payments ship) |
| **Administrator** | Ensure marketplace trust, verify professionals, resolve disputes, govern platform rules | Dense operational consoles: verification queue, user & suspension management, catalog manager, booking oversight, dispute resolution, content moderation, immutable audit log viewer, configurable business rules |

---

## 3. Functional Requirements by Domain

### 3.1 Identity & Access
- Email/password registration for Customers and Professionals (Administrators cannot self-register; provisioned via controlled CLI/bootstrap procedure).
- Email verification with expiring single-use token (tested locally via Mailpit).
- Argon2id password hashing; configurable password policy.
- Login issuing short-lived JWT access token + rotating opaque refresh token in `HttpOnly`, `SameSite`, `Secure` (production) cookie with CSRF double-submit protection.
- Logout revoking current session; "log out all devices" revoking all active sessions.
- Refresh token reuse detection revoking the token family.
- Password reset flow with expiring single-use token.
- Account lifecycle states: `PENDING_VERIFICATION`, `ACTIVE`, `SUSPENDED`, `DEACTIVATED`.

### 3.2 Service Catalog & Skills
- Hierarchical `service_categories` and `services` managed by Administrators.
- Normalized `skills` taxonomy linked to services and professionals.
- Configurable service requirements (e.g., verification tier required, estimated duration units).

### 3.3 Professional Management & Verification
- Professional profile: display name, headline, bio, years of experience, base location (optional public precision), verification status (`UNVERIFIED`, `PENDING_REVIEW`, `VERIFIED`, `REJECTED`, `SUSPENDED`).
- Skills attachment with proficiency/experience notes.
- Service offerings (linked to catalog services with base rate and pricing model).
- Service areas using PostGIS geography (radius-based coverage circles and/or explicit polygon zones).
- Weekly recurring availability windows plus explicit date exceptions/time-off blocks.
- Verification document upload (private object storage, MIME/size validation, random storage keys, never publicly browsable) reviewed by Administrators with recorded decision notes.

### 3.4 Discovery & Matching Engine
- Search professionals by service, skills, geographic location + radius, availability window, and verification status.
- Two-stage engine:
  1. **Candidate generation (PostGIS + SQL):** Hard filters for active account, required verification status, service/skill match, service-area containment/distance, and availability.
  2. **Deterministic ranking:** Normalized weighted score (0–100) across configurable factors (skill compatibility, distance, availability fit, rating, experience, verification). Weights live in database-backed `system_settings` with safe defaults — never hardcoded across files.
- Deterministic tie-breaking (e.g., shorter distance, higher completed bookings, earlier profile UUID).

### 3.5 Booking Lifecycle
- Server-enforced state machine:
  - Happy path: `REQUESTED` → `MATCHING` → `OFFERED` → `ACCEPTED` → `IN_PROGRESS` → `COMPLETED`
  - Alternative outcomes: `REJECTED`, `CANCELLED`, `EXPIRED`, `DISPUTED`
- Transactional state transitions with row-level locking (`SELECT ... FOR UPDATE`) to prevent double-booking or conflicting updates.
- Immutable `booking_status_history` for every transition (actor, from/to state, reason, timestamp).
- `Idempotency-Key` header support on booking creation and state-changing transitions.
- Customer-visible and professional-visible booking workflows strictly scoped to participating parties (plus Admin oversight).

### 3.6 Reviews & Ratings
- Only participants of a `COMPLETED` booking can submit a review (one review per customer per booking).
- Rating range 1–5 enforced by DB check constraint + API validation.
- Professionals can post one public response to a review on their profile.
- Content moderation workflow allowing Admins to hide flagged reviews with recorded reason and audit event.

### 3.7 Notifications & Asynchronous Processing
- Persistent `notifications` table (in-app notification feed with read/unread state).
- Email notifications dispatched asynchronously via Celery + Redis using a **transactional outbox** (`outbox_events`) so DB commits and task publishing remain consistent.
- Idempotent task handlers with bounded exponential backoff retries.

### 3.8 Payments & Billing (Phase 7 — Gated)
- Designed schema for `payment_records`, `payment_transactions`, `refunds`, and `invoices`.
- All monetary values stored as integer minor units (`BIGINT`) + explicit ISO-4217 currency code (never `FLOAT`).
- Implementation gated behind choosing a payment provider and verifying its sandbox webhooks. No fake/simulated payments in production.

### 3.9 Disputes, Moderation & Administration
- Customers or professionals on an eligible booking can raise a dispute (`DISPUTED` transition with reason/evidence reference).
- Admin resolution records decision, outcome notes, and immutable audit event.
- Admin account suspension/restoration revokes active sessions immediately.
- Audit logs record security- and business-sensitive mutations without logging passwords, tokens, or unnecessary PII.

---

## 4. Non-Functional Requirements

- **Security:** OWASP ASVS-aligned controls, parameterized queries only, strict CORS, security headers, rate limiting (Redis-backed with graceful degradation), least-privilege DB access.
- **Data Integrity:** PostgreSQL 17 + PostGIS 3.5 as single source of truth; FK/UNIQUE/CHECK constraints; UTC timestamps (`TIMESTAMPTZ`).
- **Observability:** Structured JSON logging with correlation IDs, Prometheus metrics, OpenTelemetry hooks, `/health/live` and `/health/ready` endpoints.
- **Performance & Hardware Budget:** Development stack must run comfortably within 8 GB RAM via hybrid local execution and Docker Compose profiles.
- **Quality:** Automated unit, DB integration, API, independent E2E verification scripts, Playwright user journeys, and Locust load benchmarks. No unverified claims.
- **Accessibility:** WCAG 2.1 AA baseline (keyboard navigation, contrast, semantic labels, form errors).

---

## 5. Honest Empty States Policy

When a query returns zero records (no professionals, no categories, no bookings, no reviews, no verification requests, no audit logs), the UI must render an informative, calm empty state with an appropriate next action — never placeholder profiles, synthetic counts, or mock chart data.

---

## 6. Unresolved Product & Business Decisions

See the final section of the initial architecture review for decisions awaiting stakeholder approval:
1. Target launch geography, currency, and default timezone.
2. Booking flow mode: direct customer selection vs. auto-dispatched offer queue (or both).
3. Professional verification policy: mandatory before listing vs. optional "Verified" badge.
4. Pricing model: hourly, fixed-price, quote-based, or hybrid.
5. Payment provider selection (e.g., Stripe vs. Razorpay) and platform commission/payout model.
6. Cancellation window and fee rules.
7. Object storage strategy for verification documents in local/prod (MinIO vs. S3/R2).
8. Public landing brand direction (confirm working name "Crewline" vs. final identity).
