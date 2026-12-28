from prometheus_client import Counter, Histogram

HTTP_REQUESTS_TOTAL = Counter(
    "crewline_http_requests_total",
    "Total HTTP requests handled by Crewline API",
    ["method", "path", "status"],
)

HTTP_REQUEST_DURATION_SECONDS = Histogram(
    "crewline_http_request_duration_seconds",
    "HTTP request duration in seconds",
    ["method", "path"],
    buckets=(0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1.0, 2.5, 5.0),
)

OUTBOX_EVENTS_DISPATCHED = Counter(
    "crewline_outbox_events_dispatched_total",
    "Total outbox events dispatched to background workers",
    ["event_type", "status"],
)

BOOKING_TRANSITIONS_TOTAL = Counter(
    "crewline_booking_transitions_total",
    "Total booking state machine transitions",
    ["from_status", "to_status"],
)
