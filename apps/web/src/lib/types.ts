export interface UserSummary {
  id: string;
  email: string;
  full_name: string;
  phone_e164: string | null;
  status: string;
  roles: string[];
  email_verified_at: string | null;
  last_login_at: string | null;
  created_at: string;
}

export interface PageResponse<T> {
  items: T[];
  total: number;
  page: number;
  page_size: number;
  total_pages: number;
}

export interface Category {
  id: string;
  parent_id: string | null;
  slug: string;
  name: string;
  description: string;
  sort_order: number;
  is_active: boolean;
}

export interface ServiceItem {
  id: string;
  category_id: string;
  category_name: string | null;
  slug: string;
  name: string;
  description: string;
  requires_verification: boolean;
  default_duration_minutes: number;
  is_active: boolean;
}

export interface SkillItem {
  id: string;
  slug: string;
  name: string;
  category_id: string | null;
  is_active: boolean;
}

export interface ProProfile {
  id: string;
  user_id: string;
  display_name: string;
  headline: string;
  bio: string;
  years_experience: number;
  verification_status: string;
  is_accepting_bookings: boolean;
  city: string;
  region: string;
  country_code: string;
  average_rating: number;
  review_count: number;
  completed_booking_count: number;
  base_lat: number | null;
  base_lng: number | null;
  skills: {
    skill_id: string;
    skill_name: string;
    skill_slug: string;
    years_experience: number;
    proficiency: string;
  }[];
  services: {
    id: string;
    service_id: string;
    service_name: string;
    service_slug: string;
    pricing_model: string;
    base_rate_minor: number | null;
    currency_code: string | null;
    notes: string;
    is_active: boolean;
  }[];
}

export interface MatchResult {
  professional_id: string;
  display_name: string;
  headline: string;
  city: string;
  region: string;
  country_code: string;
  years_experience: number;
  verification_status: string;
  average_rating: number;
  review_count: number;
  completed_booking_count: number;
  pricing_model: string;
  base_rate_minor: number | null;
  currency_code: string | null;
  matched_service_id?: string | null;
  matched_service_name?: string | null;
  matched_services?: string[];
  distance_meters: number | null;
  distance_km: number | null;
  matched_skill_count: number;
  requested_skill_count: number;
  available_for_window: boolean;
  match_score: number;
  score_breakdown: Record<string, number>;
}

export interface BookingDetail {
  id: string;
  reference_code: string;
  customer_id: string;
  customer_name?: string | null;
  professional_id: string | null;
  professional_name: string | null;
  service_id: string;
  service_name: string;
  status: string;
  lat: number;
  lng: number;
  address_line1: string;
  address_line2: string;
  city: string;
  postal_code: string;
  country_code: string;
  scheduled_start: string | null;
  scheduled_end: string | null;
  description: string;
  quoted_amount_minor: number | null;
  currency_code: string | null;
  version: number;
  created_at: string;
  updated_at: string;
  history: {
    id: string;
    from_status: string | null;
    to_status: string;
    changed_by: string | null;
    reason: string | null;
    created_at: string;
  }[];
  assignments: {
    id: string;
    professional_id: string;
    professional_name: string;
    status: string;
    match_score: number | null;
    distance_meters: number | null;
    expires_at: string | null;
    responded_at: string | null;
  }[];
}

export interface NotificationItem {
  id: string;
  channel: string;
  notification_type: string;
  title: string;
  body: string;
  data: Record<string, unknown>;
  read_at: string | null;
  created_at: string;
}

export interface ReviewItem {
  id: string;
  booking_id: string;
  customer_id: string;
  professional_id: string;
  rating: number;
  comment: string | null;
  hidden_at: string | null;
  created_at: string;
  response: {
    id: string;
    professional_id: string;
    response_text: string;
    created_at: string;
  } | null;
}

export interface DisputeItem {
  id: string;
  booking_id: string;
  opened_by: string;
  reason_code: string;
  description: string;
  status: string;
  resolution_notes: string | null;
  resolved_at: string | null;
  created_at: string;
}

export interface AdminOverview {
  total_users: number;
  active_users: number;
  suspended_users: number;
  total_professionals: number;
  verified_professionals: number;
  pending_verifications: number;
  total_categories: number;
  total_services: number;
  total_skills: number;
  total_bookings: number;
  bookings_by_status: Record<string, number>;
  open_disputes: number;
  total_reviews: number;
  pending_outbox_events: number;
  failed_outbox_events: number;
}

export interface AuditLogItem {
  id: string;
  actor_id: string | null;
  actor_role: string | null;
  action: string;
  resource_type: string;
  resource_id: string | null;
  ip_address: string | null;
  request_id: string | null;
  before_state: Record<string, unknown> | null;
  after_state: Record<string, unknown> | null;
  created_at: string;
}

export interface SystemSettingItem {
  key: string;
  value: Record<string, unknown>;
  description: string;
  updated_at: string;
}

export interface VerificationItem {
  id: string;
  professional_id: string;
  professional_name?: string | null;
  professional_email?: string | null;
  city?: string | null;
  status: string;
  submitted_at: string;
  reviewed_at: string | null;
  decision_notes: string | null;
  documents: {
    id: string;
    verification_id: string;
    document_type: string;
    original_filename: string;
    mime_type: string;
    size_bytes: number;
    uploaded_at: string;
  }[];
}

export interface AnalyticsSummary {
  window_days: number;
  currency_code: string;
  payments_enabled: boolean;
  total_users: number;
  active_users: number;
  suspended_users: number;
  new_users_in_window: number;
  total_professionals: number;
  verified_professionals: number;
  pending_professionals: number;
  unverified_professionals: number;
  rejected_professionals: number;
  accepting_professionals: number;
  pending_verifications: number;
  approved_verifications: number;
  rejected_verifications: number;
  total_categories: number;
  total_services: number;
  total_skills: number;
  total_bookings: number;
  completed_bookings: number;
  cancelled_bookings: number;
  active_bookings: number;
  pending_bookings: number;
  rejected_bookings: number;
  expired_bookings: number;
  disputed_bookings: number;
  cancellation_rate_pct: number;
  completion_rate_pct: number;
  open_disputes: number;
  total_disputes: number;
  total_reviews: number;
  average_platform_rating: number;
  total_worker_earnings_minor: number;
  total_gross_captured_minor: number;
  total_platform_fee_minor: number;
  total_refunded_minor: number;
  total_completed_quoted_minor: number;
  total_cancelled_quoted_minor: number;
  pending_outbox_events: number;
  failed_outbox_events: number;
}

export interface CategoryBreakdown {
  category_id: string;
  category_name: string;
  service_count: number;
  total_workers: number;
  verified_workers: number;
  total_bookings: number;
  completed_bookings: number;
  cancelled_bookings: number;
  quoted_value_minor: number;
  captured_earnings_minor: number;
}

export interface ServiceBreakdown {
  service_id: string;
  service_name: string;
  category_name: string;
  worker_count: number;
  total_bookings: number;
  completed_bookings: number;
  cancelled_bookings: number;
  quoted_value_minor: number;
}

export interface WorkerPerformanceRow {
  professional_id: string;
  user_id: string;
  display_name: string;
  email: string;
  city: string;
  verification_status: string;
  is_accepting_bookings: boolean;
  service_count: number;
  primary_categories: string[];
  total_bookings: number;
  completed_bookings: number;
  cancelled_bookings: number;
  active_bookings: number;
  cancellation_rate_pct: number;
  average_rating: number;
  review_count: number;
  completed_quoted_minor: number;
  captured_gross_minor: number;
  captured_fee_minor: number;
  captured_net_earnings_minor: number;
  currency_code: string;
  joined_at: string;
}

export interface TimeseriesPoint {
  bucket_date: string;
  bookings_created: number;
  bookings_completed: number;
  bookings_cancelled: number;
  new_users: number;
  new_workers: number;
  captured_earnings_minor: number;
  completed_quoted_minor: number;
}

export interface AdminAnalytics {
  summary: AnalyticsSummary;
  bookings_by_status: Record<string, number>;
  workers_by_category: CategoryBreakdown[];
  top_services: ServiceBreakdown[];
  worker_performance: WorkerPerformanceRow[];
  timeseries: TimeseriesPoint[];
  pending_verification_queue: VerificationItem[];
}
