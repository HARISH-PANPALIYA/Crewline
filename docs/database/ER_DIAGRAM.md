# Crewline — Entity-Relationship Diagram

```mermaid
erDiagram
    users ||--o{ user_roles : has
    roles ||--o{ user_roles : grants
    users ||--o{ user_sessions : opens
    user_sessions ||--o{ refresh_tokens : rotates
    users ||--o{ email_verifications : verifies
    users ||--o{ password_reset_tokens : resets

    users ||--o| professional_profiles : owns
    professional_profiles ||--o{ professional_skills : lists
    skills ||--o{ professional_skills : categorizes
    service_categories ||--o{ service_categories : parents
    service_categories ||--o{ services : groups
    services ||--o{ service_requirements : defines
    skills ||--o{ service_requirements : satisfies

    professional_profiles ||--o{ professional_services : offers
    services ||--o{ professional_services : offered_as
    professional_profiles ||--o{ service_areas : covers
    professional_profiles ||--o{ professional_verifications : submits
    professional_verifications ||--o{ professional_documents : attaches
    professional_profiles ||--o{ availability_rules : schedules
    professional_profiles ||--o{ availability_exceptions : overrides

    users ||--o{ bookings : requests
    professional_profiles ||--o{ bookings : fulfills
    services ||--o{ bookings : for_service
    bookings ||--o{ booking_status_history : tracks
    bookings ||--o{ booking_assignments : offers
    professional_profiles ||--o{ booking_assignments : receives
    bookings ||--o{ booking_events : logs

    bookings ||--o| reviews : receives
    reviews ||--o| review_responses : answered_by

    bookings ||--o{ payment_records : billed_by
    payment_records ||--o{ payment_transactions : records
    payment_records ||--o{ refunds : refunds
    bookings ||--o{ invoices : invoices

    bookings ||--o{ disputes : escalated_to
    users ||--o{ notifications : notified
    users ||--o{ audit_logs : performs
```

> Standalone operational tables (no strict FK requirement to avoid coupling): `outbox_events`, `system_settings`, and `idempotency_keys` (scoped by `user_id`).
