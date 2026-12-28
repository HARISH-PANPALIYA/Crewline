# Crewline — Database Design

**Primary Database:** PostgreSQL 17 with PostGIS 3.5  
**Timezone Standard:** All timestamps `TIMESTAMPTZ` stored in UTC  
**Primary Keys:** `UUID` (generated server-side via `gen_random_uuid()` or Python `uuid4` / ordered `uuid7`)  
**Money Standard:** `BIGINT` minor units (e.g., cents/paise) + `CHAR(3)` ISO-4217 currency code — **never `FLOAT` or `DOUBLE PRECISION`**  
**Soft Deletes:** Used **selectively** only where historical references require retention (`users.deactivated_at`, `service_categories.is_active`, `services.is_active`, `reviews.hidden_at`). Core audit/history/ledger rows are append-only.

---

## 1. Schema Groups & Key Constraints

### 1.1 Identity & Access (`identity` module)
- **`roles`**: `id (SMALLINT PK)`, `code (UNIQUE: customer | professional | admin)`, `name`, `description`.
- **`users`**: `id (UUID PK)`, `email (CITEXT or lower-indexed VARCHAR(255) UNIQUE)`, `password_hash (TEXT, Argon2id)`, `full_name`, `phone_e164 (nullable)`, `status (CHECK: PENDING_VERIFICATION | ACTIVE | SUSPENDED | DEACTIVATED)`, `email_verified_at (TIMESTAMPTZ nullable)`, `last_login_at`, `deactivated_at`, `created_at`, `updated_at`.
  - Unique functional index on `LOWER(email)`.
- **`user_roles`**: composite PK `(user_id FK→users, role_id FK→roles)`, `assigned_at`, `assigned_by (FK→users nullable)`.
- **`user_sessions`**: `id (UUID PK)`, `user_id (FK→users)`, `ip_address (INET nullable)`, `user_agent (TEXT nullable)`, `revoked_at`, `revoked_reason`, `created_at`, `last_seen_at`.
- **`refresh_tokens`**: `id (UUID PK)`, `session_id (FK→user_sessions)`, `family_id (UUID INDEX)`, `token_hash (CHAR(64) UNIQUE, SHA-256)`, `expires_at`, `revoked_at`, `replaced_by_id (FK→refresh_tokens nullable)`, `created_at`.
- **`email_verifications`**: `id (UUID PK)`, `user_id (FK→users)`, `token_hash (CHAR(64) UNIQUE)`, `expires_at`, `consumed_at`, `created_at`.
- **`password_reset_tokens`**: `id (UUID PK)`, `user_id (FK→users)`, `token_hash (CHAR(64) UNIQUE)`, `expires_at`, `consumed_at`, `created_at`.

### 1.2 Service Catalog & Skills (`catalog` module)
- **`service_categories`**: `id (UUID PK)`, `parent_id (FK→service_categories nullable)`, `slug (UNIQUE)`, `name`, `description`, `sort_order`, `is_active`, `created_at`, `updated_at`.
- **`services`**: `id (UUID PK)`, `category_id (FK→service_categories)`, `slug (UNIQUE)`, `name`, `description`, `requires_verification (BOOL default true)`, `default_duration_minutes (INT CHECK > 0)`, `is_active`, `created_at`, `updated_at`.
- **`skills`**: `id (UUID PK)`, `slug (UNIQUE)`, `name`, `category_id (FK→service_categories nullable)`, `is_active`, `created_at`.
- **`service_requirements`**: `id (UUID PK)`, `service_id (FK→services)`, `skill_id (FK→skills nullable)`, `requirement_type (CHECK: REQUIRED_SKILL | OPTIONAL_SKILL | DOCUMENT_TYPE | CERTIFICATION)`, `label`, `is_mandatory (BOOL)`, `created_at`.

### 1.3 Professional Management & Verification (`professionals`, `locations`, `availability`)
- **`professional_profiles`**: `id (UUID PK)`, `user_id (UUID UNIQUE FK→users)`, `display_name`, `headline`, `bio`, `years_experience (SMALLINT CHECK >= 0)`, `verification_status (CHECK: UNVERIFIED | PENDING_REVIEW | VERIFIED | REJECTED | SUSPENDED)`, `is_accepting_bookings (BOOL default false)`, `base_location (GEOGRAPHY(POINT, 4326) nullable)`, `city`, `region`, `country_code (CHAR(2))`, `average_rating (NUMERIC(3,2) default 0 CHECK 0..5)`, `review_count (INT default 0 CHECK >= 0)`, `completed_booking_count (INT default 0 CHECK >= 0)`, `created_at`, `updated_at`.
  - `GIST` index on `base_location`.
  - Composite B-tree index on `(verification_status, is_accepting_bookings)`.
- **`professional_skills`**: composite PK `(professional_id FK→professional_profiles, skill_id FK→skills)`, `years_experience (SMALLINT CHECK >= 0)`, `proficiency (CHECK: BASIC | INTERMEDIATE | ADVANCED | EXPERT)`, `created_at`.
- **`professional_services`**: `id (UUID PK)`, `professional_id (FK→professional_profiles)`, `service_id (FK→services)`, `pricing_model (CHECK: HOURLY | FIXED | QUOTE)`, `base_rate_minor (BIGINT CHECK >= 0 nullable)`, `currency_code (CHAR(3) nullable)`, `is_active (BOOL)`, `UNIQUE(professional_id, service_id)`, `created_at`, `updated_at`.
- **`service_areas`**: `id (UUID PK)`, `professional_id (FK→professional_profiles)`, `label`, `area_type (CHECK: RADIUS | POLYGON)`, `center_point (GEOGRAPHY(POINT, 4326) nullable)`, `radius_meters (INT CHECK > 0 AND <= 200000 nullable)`, `boundary (GEOGRAPHY(POLYGON, 4326) nullable)`, `is_active (BOOL)`, `created_at`, `updated_at`.
  - `CHECK` constraint enforcing `(area_type='RADIUS' AND center_point IS NOT NULL AND radius_meters IS NOT NULL AND boundary IS NULL) OR (area_type='POLYGON' AND boundary IS NOT NULL)`.
  - `GIST` indexes on `center_point` and `boundary`.
- **`professional_verifications`**: `id (UUID PK)`, `professional_id (FK→professional_profiles)`, `status (CHECK: PENDING_REVIEW | APPROVED | REJECTED | REVOKED)`, `submitted_at`, `reviewed_at`, `reviewed_by (FK→users nullable)`, `decision_notes (TEXT nullable)`, `created_at`.
- **`professional_documents`**: `id (UUID PK)`, `verification_id (FK→professional_verifications)`, `professional_id (FK→professional_profiles)`, `document_type (CHECK: GOVERNMENT_ID | LICENSE | CERTIFICATION | INSURANCE | PORTFOLIO)`, `storage_key (UNIQUE, private bucket key)`, `original_filename (sanitized)`, `mime_type`, `size_bytes (BIGINT CHECK > 0)`, `sha256_checksum (CHAR(64))`, `uploaded_at`.
- **`availability_rules`**: `id (UUID PK)`, `professional_id (FK→professional_profiles)`, `day_of_week (SMALLINT CHECK 0..6)`, `start_time (TIME)`, `end_time (TIME)`, `timezone (VARCHAR(64), IANA name)`, `is_active (BOOL)`, `CHECK (end_time > start_time)`.
- **`availability_exceptions`**: `id (UUID PK)`, `professional_id (FK→professional_profiles)`, `starts_at (TIMESTAMPTZ)`, `ends_at (TIMESTAMPTZ)`, `exception_type (CHECK: UNAVAILABLE | EXTRA_AVAILABLE)`, `reason (nullable)`, `CHECK (ends_at > starts_at)`.

### 1.4 Bookings & Idempotency (`bookings` module)
- **`bookings`**: `id (UUID PK)`, `reference_code (VARCHAR(24) UNIQUE)`, `customer_id (FK→users)`, `professional_id (FK→professional_profiles nullable)`, `service_id (FK→services)`, `status (CHECK: REQUESTED | MATCHING | OFFERED | ACCEPTED | IN_PROGRESS | COMPLETED | REJECTED | CANCELLED | EXPIRED | DISPUTED)`, `service_location (GEOGRAPHY(POINT, 4326))`, `address_line1`, `address_line2`, `city`, `postal_code`, `country_code`, `scheduled_start (TIMESTAMPTZ nullable)`, `scheduled_end (TIMESTAMPTZ nullable)`, `description (TEXT)`, `quoted_amount_minor (BIGINT CHECK >= 0 nullable)`, `currency_code (CHAR(3) nullable)`, `version (INT default 1 NOT NULL)`, `created_at`, `updated_at`.
  - `CHECK (scheduled_end IS NULL OR scheduled_start IS NULL OR scheduled_end > scheduled_start)`.
  - `GIST` index on `service_location`.
  - Partial/composite indexes on `(customer_id, created_at DESC)`, `(professional_id, status, scheduled_start)`, `(status, created_at DESC)`.
- **`booking_status_history`**: `id (UUID PK)`, `booking_id (FK→bookings)`, `from_status (nullable)`, `to_status`, `changed_by (FK→users nullable)`, `reason (TEXT nullable)`, `metadata (JSONB)`, `created_at` (append-only).
- **`booking_assignments`**: `id (UUID PK)`, `booking_id (FK→bookings)`, `professional_id (FK→professional_profiles)`, `status (CHECK: OFFERED | ACCEPTED | REJECTED | EXPIRED | WITHDRAWN)`, `match_score (NUMERIC(5,2) nullable)`, `distance_meters (INT nullable)`, `expires_at (TIMESTAMPTZ nullable)`, `responded_at (TIMESTAMPTZ nullable)`, `created_at`.
  - Partial unique index ensuring at most one `ACCEPTED` assignment per `booking_id`.
- **`booking_events`**: `id (UUID PK)`, `booking_id (FK→bookings)`, `actor_id (FK→users nullable)`, `event_type`, `payload (JSONB)`, `created_at` (append-only timeline).
- **`idempotency_keys`**: `id (UUID PK)`, `user_id (FK→users)`, `endpoint (VARCHAR(120))`, `idempotency_key (VARCHAR(128))`, `request_hash (CHAR(64))`, `response_status (SMALLINT)`, `response_body (JSONB)`, `expires_at`, `created_at`, `UNIQUE(user_id, endpoint, idempotency_key)`.

### 1.5 Reviews & Ratings (`reviews` module)
- **`reviews`**: `id (UUID PK)`, `booking_id (UUID UNIQUE FK→bookings)`, `customer_id (FK→users)`, `professional_id (FK→professional_profiles)`, `rating (SMALLINT CHECK 1..5)`, `comment (TEXT nullable)`, `hidden_at (TIMESTAMPTZ nullable)`, `hidden_by (FK→users nullable)`, `moderation_reason (TEXT nullable)`, `created_at`, `updated_at`.
- **`review_responses`**: `id (UUID PK)`, `review_id (UUID UNIQUE FK→reviews)`, `professional_id (FK→professional_profiles)`, `response_text (TEXT)`, `created_at`, `updated_at`.

### 1.6 Financial Operations (`payments` module — Phase 7, provider-gated)
- **`payment_records`**: `id (UUID PK)`, `booking_id (FK→bookings)`, `payer_id (FK→users)`, `payee_professional_id (FK→professional_profiles)`, `provider (VARCHAR(32))`, `provider_intent_id (VARCHAR(128) UNIQUE nullable)`, `amount_minor (BIGINT CHECK > 0)`, `platform_fee_minor (BIGINT CHECK >= 0)`, `currency_code (CHAR(3))`, `status (CHECK: PENDING | AUTHORIZED | CAPTURED | FAILED | REFUNDED | PARTIALLY_REFUNDED)`, `created_at`, `updated_at`.
- **`payment_transactions`**: append-only ledger of provider events (`id`, `payment_record_id`, `provider_event_id UNIQUE`, `transaction_type`, `amount_minor`, `currency_code`, `status`, `raw_payload_sanitized JSONB`, `occurred_at`, `recorded_at`).
- **`refunds`**: `id`, `payment_record_id`, `provider_refund_id UNIQUE nullable`, `amount_minor CHECK > 0`, `currency_code`, `reason`, `status`, `requested_by`, `created_at`, `updated_at`.
- **`invoices`**: `id`, `invoice_number UNIQUE`, `booking_id`, `payment_record_id nullable`, `issued_to_user_id`, `subtotal_minor`, `tax_minor`, `total_minor`, `currency_code`, `status`, `issued_at`.

### 1.7 Operations, Outbox, Disputes & Governance
- **`notifications`**: `id (UUID PK)`, `user_id (FK→users)`, `channel (CHECK: IN_APP | EMAIL)`, `notification_type`, `title`, `body`, `data (JSONB)`, `read_at (TIMESTAMPTZ nullable)`, `sent_at (TIMESTAMPTZ nullable)`, `created_at`.
- **`outbox_events`**: `id (UUID PK)`, `aggregate_type`, `aggregate_id (UUID)`, `event_type`, `dedup_key (VARCHAR(128) UNIQUE)`, `payload (JSONB)`, `status (CHECK: PENDING | DISPATCHED | FAILED)`, `attempts (SMALLINT default 0)`, `next_attempt_at (TIMESTAMPTZ)`, `last_error (TEXT nullable)`, `dispatched_at (TIMESTAMPTZ nullable)`, `created_at`.
  - Partial index on `(next_attempt_at)` WHERE `status = 'PENDING'`.
- **`disputes`**: `id (UUID PK)`, `booking_id (FK→bookings)`, `opened_by (FK→users)`, `reason_code`, `description`, `status (CHECK: OPEN | UNDER_REVIEW | RESOLVED | CLOSED)`, `resolution_notes (TEXT nullable)`, `resolved_by (FK→users nullable)`, `resolved_at (TIMESTAMPTZ nullable)`, `created_at`, `updated_at`.
- **`audit_logs`**: `id (UUID PK)`, `actor_id (FK→users nullable)`, `actor_role (nullable)`, `action`, `resource_type`, `resource_id (nullable)`, `ip_address (INET nullable)`, `request_id (nullable)`, `before_state (JSONB nullable)`, `after_state (JSONB nullable)`, `created_at` (append-only, never stores passwords/tokens).
- **`system_settings`**: `key (VARCHAR(100) PK)`, `value (JSONB)`, `description`, `updated_by (FK→users nullable)`, `updated_at`. (Holds configurable matching weights, booking expiration windows, upload size limits, etc.)

---

## 2. Explicit Geospatial Modeling Strategy

- **SRID:** WGS 84 (`EPSG:4326`).
- **Type:** `GEOGRAPHY` (not planar `GEOMETRY`) so `ST_DWithin` and `ST_Distance` compute accurate ellipsoidal meters globally without UTM projection guesswork.
- **Indexing:** `GIST` indexes on `professional_profiles.base_location`, `service_areas.center_point`, `service_areas.boundary`, and `bookings.service_location`.
- **Never** approximate distances by subtracting latitude/longitude degrees.
- **Privacy:** Public search responses return approximate distance (e.g., rounded to 100 m or km band) rather than exposing a professional's exact home street coordinates unless explicitly opted in.
