"use client";

import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { MapPin, ShieldCheck, Star } from "lucide-react";
import { Suspense, useEffect, useState } from "react";
import { PublicHeader } from "@/components/AppShell";
import { PublicFooter } from "@/components/PublicFooter";
import { LocationPicker, type SelectedLocation } from "@/components/LocationPicker";
import {
  Badge,
  Button,
  EmptyState,
  ErrorBanner,
  Field,
  inputClass,
  LoadingState,
  Panel,
  statusTone,
} from "@/design-system/components";
import { apiFetch, formatDateTime, formatMoneyMinor } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import type { PageResponse, ProProfile, ReviewItem } from "@/lib/types";

function ProfessionalDetailContent() {
  const params = useParams<{ id: string }>();
  const sp = useSearchParams();
  const preferredService = sp.get("service") || "";
  const initialQuery = sp.get("q") || "";
  const router = useRouter();
  const { user } = useAuth();
  const [pro, setPro] = useState<ProProfile | null>(null);
  const [reviews, setReviews] = useState<ReviewItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [serviceId, setServiceId] = useState("");
  const [address, setAddress] = useState("");
  const [city, setCity] = useState("");
  const [location, setLocation] = useState<SelectedLocation | null>(null);
  const [description, setDescription] = useState(initialQuery);
  const [bookingBusy, setBookingBusy] = useState(false);
  const [bookingMsg, setBookingMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!params?.id) return;
    Promise.all([
      apiFetch<ProProfile>(`/professionals/${params.id}`, { skipAuth: true }),
      apiFetch<PageResponse<ReviewItem>>(`/reviews/professionals/${params.id}`, {
        skipAuth: true,
      }),
    ])
      .then(([p, r]) => {
        setPro(p);
        setReviews(r.items);
        const matchSvc = preferredService
          ? p.services.find((s) => s.service_id === preferredService)
          : undefined;
        if (matchSvc) setServiceId(matchSvc.service_id);
        else if (p.services.length > 0) setServiceId(p.services[0].service_id);
        if (p.city) setCity(p.city);
      })
      .catch((err) => setError(err instanceof Error ? err.message : "Profile not found."))
      .finally(() => setLoading(false));
  }, [params?.id]);

  async function submitBooking(e: React.FormEvent) {
    e.preventDefault();
    if (!user) {
      router.push(`/login?next=/professionals/${params.id}`);
      return;
    }
    if (!location) {
      setError("Please select your service location on the map.");
      return;
    }
    setBookingBusy(true);
    setError(null);
    setBookingMsg(null);
    try {
      const idemKey = `web-${crypto.randomUUID()}`;
      const res = await apiFetch<{ id: string; reference_code: string }>("/bookings", {
        method: "POST",
        headers: { "Idempotency-Key": idemKey },
        body: JSON.stringify({
          service_id: serviceId,
          preferred_professional_id: pro?.id,
          lat: location.lat,
          lng: location.lng,
          address_line1: address || location.label.slice(0, 180),
          city: city || location.city || "Local",
          description,
        }),
      });
      setBookingMsg(`Booking ${res.reference_code} submitted.`);
      setTimeout(() => router.push(`/customer/bookings`), 900);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not create booking.");
    } finally {
      setBookingBusy(false);
    }
  }

  return (
    <main className="mx-auto max-w-6xl px-6 py-10 space-y-6">
        {loading ? (
          <LoadingState label="Loading professional profile..." />
        ) : !pro ? (
          <ErrorBanner message={error || "Professional profile not found."} />
        ) : (
          <div className="grid gap-6 lg:grid-cols-3">
            <div className="lg:col-span-2 space-y-6">
              <Panel>
                <div className="flex flex-wrap items-center gap-3">
                  <h1 className="font-editorial text-3xl text-[var(--ink-primary)]">
                    {pro.display_name}
                  </h1>
                  <Badge tone={statusTone(pro.verification_status)}>
                    {pro.verification_status === "VERIFIED" && (
                      <ShieldCheck className="h-3 w-3 mr-1" />
                    )}
                    {pro.verification_status}
                  </Badge>
                  <Badge tone={pro.is_accepting_bookings ? "success" : "danger"}>
                    {pro.is_accepting_bookings ? "ACTIVE" : "INACTIVE"}
                  </Badge>
                </div>
                <p className="mt-2 text-sm text-[var(--ink-secondary)]">{pro.headline}</p>
                <div className="mt-4 flex flex-wrap gap-5 text-xs text-[var(--ink-muted)]">
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="h-3.5 w-3.5" />
                    {[pro.city, pro.region, pro.country_code].filter(Boolean).join(", ") ||
                      "Location not specified"}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Star className="h-3.5 w-3.5 text-[var(--earth)]" />
                    {pro.review_count > 0
                      ? `${pro.average_rating.toFixed(1)} (${pro.review_count} reviews)`
                      : "No reviews yet"}
                  </span>
                  <span>{pro.years_experience} years experience</span>
                  <span>{pro.completed_booking_count} completed jobs</span>
                </div>
                {pro.bio && (
                  <p className="mt-5 text-sm leading-relaxed text-[var(--ink-secondary)] whitespace-pre-line">
                    {pro.bio}
                  </p>
                )}
              </Panel>

              <Panel title="Offered Services">
                {pro.services.length === 0 ? (
                  <EmptyState
                    title="No services listed"
                    description="This professional has not attached any catalog services yet."
                  />
                ) : (
                  <div className="divide-y divide-[var(--border-default)]">
                    {pro.services.map((s) => (
                      <div key={s.id} className="flex items-center justify-between py-3">
                        <div>
                          <div className="text-sm font-medium text-[var(--ink-primary)]">
                            {s.service_name}
                          </div>
                          {s.notes && <p className="text-xs text-[var(--ink-muted)]">{s.notes}</p>}
                        </div>
                        <div className="text-right font-mono text-xs text-[var(--ink-secondary)]">
                          {formatMoneyMinor(s.base_rate_minor, s.currency_code)} · {s.pricing_model}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </Panel>

              {pro.skills.length > 0 && (
                <Panel title="Skills & Proficiency">
                  <div className="flex flex-wrap gap-2">
                    {pro.skills.map((sk) => (
                      <Badge key={sk.skill_id} tone="neutral">
                        {sk.skill_name} · {sk.proficiency}
                      </Badge>
                    ))}
                  </div>
                </Panel>
              )}

              <Panel title={`Reviews (${reviews.length})`}>
                {reviews.length === 0 ? (
                  <EmptyState
                    title="No reviews yet"
                    description="Reviews appear only after verified customers complete bookings with this professional."
                  />
                ) : (
                  <div className="divide-y divide-[var(--border-default)]">
                    {reviews.map((rev) => (
                      <div key={rev.id} className="py-4 space-y-2">
                        <div className="flex items-center justify-between">
                          <span className="inline-flex items-center gap-1 text-sm font-medium text-[var(--earth)]">
                            <Star className="h-3.5 w-3.5 fill-current" />
                            {rev.rating}.0
                          </span>
                          <span className="text-xs text-[var(--ink-muted)]">
                            {formatDateTime(rev.created_at)}
                          </span>
                        </div>
                        {rev.comment && (
                          <p className="text-sm text-[var(--ink-secondary)]">{rev.comment}</p>
                        )}
                        {rev.response && (
                          <div className="ml-4 border-l-2 border-[var(--accent)] pl-3 text-xs text-[var(--ink-muted)]">
                            <strong className="text-[var(--ink-secondary)]">
                              Professional reply:
                            </strong>{" "}
                            {rev.response.response_text}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </Panel>
            </div>

            <div>
              <Panel
                title="Request a Booking"
                description="Direct booking offer sent straight to this professional."
              >
                {user && user.id === pro.user_id && (
                  <div className="mb-3 rounded-[4px] border border-[#c7b079] bg-[#fbf8f0] px-3 py-2 text-xs text-[var(--ink-secondary)]">
                    This is your own worker profile. To test sending a job request, sign in with a
                    separate customer account (for example, in an Incognito/private window).
                  </div>
                )}
                {!pro.is_accepting_bookings && (
                  <div className="mb-3 rounded-[4px] border border-[#e4c3be] bg-[var(--danger-soft)] px-3 py-2 text-xs text-[var(--danger)]">
                    This worker is currently <strong>Inactive</strong> and not accepting new job
                    requests.
                  </div>
                )}
                {error && <div className="mb-3"><ErrorBanner message={error} /></div>}
                {bookingMsg && (
                  <div className="mb-3 rounded-[4px] bg-[var(--success-soft)] px-3 py-2 text-xs text-[var(--success)]">
                    {bookingMsg}
                  </div>
                )}
                <form onSubmit={submitBooking} className="space-y-4">
                  <Field label="Service">
                    <select
                      className={inputClass}
                      value={serviceId}
                      onChange={(e) => setServiceId(e.target.value)}
                      required
                    >
                      {pro.services.map((s) => (
                        <option key={s.service_id} value={s.service_id}>
                          {s.service_name}
                        </option>
                      ))}
                    </select>
                  </Field>
                  <Field label="Street Address">
                    <input
                      className={inputClass}
                      value={address}
                      onChange={(e) => setAddress(e.target.value)}
                      placeholder="123 Main Street"
                      required
                    />
                  </Field>
                  <Field label="City">
                    <input
                      className={inputClass}
                      value={city}
                      onChange={(e) => setCity(e.target.value)}
                      required
                    />
                  </Field>
                  <Field label="Service Location">
                    <LocationPicker
                      value={location}
                      onChange={(loc) => {
                        setLocation(loc);
                        if (loc.city && !city) setCity(loc.city);
                        if (!address) setAddress(loc.label.slice(0, 180));
                      }}
                      showRadius={false}
                      heightClass="h-44"
                    />
                  </Field>
                  <Field label="Job Details">
                    <textarea
                      className={inputClass}
                      rows={3}
                      value={description}
                      onChange={(e) => setDescription(e.target.value)}
                      placeholder="Describe the work needed..."
                    />
                  </Field>
                  <Button
                    type="submit"
                    loading={bookingBusy}
                    disabled={
                      !pro.services.length ||
                      !pro.is_accepting_bookings ||
                      Boolean(user && user.id === pro.user_id)
                    }
                    className="w-full"
                  >
                    {!pro.is_accepting_bookings
                      ? "Worker Currently Inactive"
                      : user && user.id === pro.user_id
                      ? "Cannot Book Your Own Profile"
                      : user
                      ? "Submit Booking Request"
                      : "Sign in to Book"}
                  </Button>
                  {!user && (
                    <p className="text-center text-xs text-[var(--ink-muted)]">
                      No account yet?{" "}
                      <Link href="/register" className="text-[var(--accent)] underline">
                        Register free
                      </Link>
                    </p>
                  )}
                </form>
              </Panel>
            </div>
          </div>
        )}
      </main>
  );
}

export default function ProfessionalDetailPage() {
  return (
    <div className="min-h-screen flex flex-col bg-[var(--bg-canvas)]">
      <PublicHeader />
      <div className="flex-1">
        <Suspense fallback={<LoadingState label="Loading professional profile..." />}>
          <ProfessionalDetailContent />
        </Suspense>
      </div>
      <PublicFooter />
    </div>
  );
}
