"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { LocationPicker, type SelectedLocation } from "@/components/LocationPicker";
import {
  Badge,
  Button,
  EmptyState,
  ErrorBanner,
  Field,
  inputClass,
  LoadingState,
  PageHeader,
  Panel,
  StatTile,
  statusTone,
} from "@/design-system/components";
import { apiFetch, formatDateTime } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import type { BookingDetail, PageResponse, ServiceItem } from "@/lib/types";

export default function CustomerOverviewPage() {
  const { user } = useAuth();
  const [bookings, setBookings] = useState<BookingDetail[]>([]);
  const [services, setServices] = useState<ServiceItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Quick auto-match booking request
  const [serviceId, setServiceId] = useState("");
  const [address, setAddress] = useState("");
  const [city, setCity] = useState("");
  const [location, setLocation] = useState<SelectedLocation | null>(null);
  const [radiusKm, setRadiusKm] = useState(15);
  const [description, setDescription] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  async function load() {
    setLoading(true);
    try {
      const [b, s] = await Promise.all([
        apiFetch<PageResponse<BookingDetail>>("/bookings/my?role_scope=customer&page_size=5"),
        apiFetch<ServiceItem[]>("/services", { skipAuth: true }),
      ]);
      setBookings(b.items);
      setServices(s);
      if (s.length > 0 && !serviceId) setServiceId(s[0].id);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load workspace.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function submitAutoMatch(e: React.FormEvent) {
    e.preventDefault();
    if (!location) {
      setError("Please select your location using current location or the map search.");
      return;
    }
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const res = await apiFetch<BookingDetail>("/bookings", {
        method: "POST",
        headers: { "Idempotency-Key": `auto-${crypto.randomUUID()}` },
        body: JSON.stringify({
          service_id: serviceId,
          address_line1: address || location.label.slice(0, 180),
          city: city || location.city || "Local",
          lat: location.lat,
          lng: location.lng,
          description,
          radius_km: radiusKm,
        }),
      });
      setNotice(`Booking ${res.reference_code} created (${res.status}).`);
      setAddress("");
      setDescription("");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not submit booking.");
    } finally {
      setBusy(false);
    }
  }

  const activeCount = bookings.filter((b) => ["ACCEPTED", "IN_PROGRESS"].includes(b.status)).length;
  const pendingCount = bookings.filter((b) => ["REQUESTED", "MATCHING", "OFFERED"].includes(b.status)).length;
  const completedCount = bookings.filter((b) => b.status === "COMPLETED").length;

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Customer Workspace"
        title={`Welcome back, ${user?.full_name.split(" ")[0] || "there"}`}
        description="Submit a new service request or track active jobs and routes."
        actions={
          <Link href="/discover">
            <Button size="sm">Search professionals</Button>
          </Link>
        }
      />

      {!loading && (
        <div className="grid gap-4 sm:grid-cols-3">
          <StatTile label="Active Bookings" value={activeCount} tone="teal" hint="Accepted or in progress" />
          <StatTile label="Awaiting Worker" value={pendingCount} tone="earth" hint="Requested or offered" />
          <StatTile label="Completed" value={completedCount} tone="accent" hint="In recent bookings" />
        </div>
      )}

      {error && <ErrorBanner message={error} onRetry={load} />}
      {notice && (
        <div className="rounded-[4px] border border-[#bdd9c7] bg-[var(--success-soft)] px-4 py-3 text-xs text-[var(--success)]">
          {notice}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        <Panel
          title="Auto-Match Service Request"
          description="Automatically matches and offers your job to the top eligible nearby professionals."
        >
          {services.length === 0 ? (
            <EmptyState
              title="No services available yet"
              description="Platform administrators have not published any catalog services yet."
            />
          ) : (
            <form onSubmit={submitAutoMatch} className="space-y-3.5">
              <Field label="Service">
                <select
                  className={inputClass}
                  value={serviceId}
                  onChange={(e) => setServiceId(e.target.value)}
                >
                  {services.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Street Address">
                <input
                  className={inputClass}
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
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
              <Field label="Location & Match Radius">
                <LocationPicker
                  value={location}
                  onChange={(loc) => {
                    setLocation(loc);
                    if (loc.city && !city) setCity(loc.city);
                    if (!address) setAddress(loc.label.slice(0, 180));
                  }}
                  radiusKm={radiusKm}
                  onRadiusChange={setRadiusKm}
                  showRadius
                  heightClass="h-48"
                />
              </Field>
              <Field label="Description">
                <textarea
                  className={inputClass}
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Scope, timing notes, or requirements..."
                />
              </Field>
              <Button type="submit" loading={busy}>
                Submit & Match
              </Button>
            </form>
          )}
        </Panel>

        <Panel
          title="Recent Bookings"
          actions={
            <Link href="/customer/bookings" className="text-xs text-[var(--accent)] hover:underline">
              View all →
            </Link>
          }
        >
          {loading ? (
            <LoadingState />
          ) : bookings.length === 0 ? (
            <EmptyState
              title="No bookings yet"
              description="When you request a service, live status updates will appear here."
            />
          ) : (
            <div className="divide-y divide-[var(--border-default)]">
              {bookings.map((b) => (
                <div key={b.id} className="flex items-center justify-between gap-3 py-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs text-[var(--ink-muted)]">
                        {b.reference_code}
                      </span>
                      <span className="text-sm font-medium">{b.service_name}</span>
                    </div>
                    <p className="text-xs text-[var(--ink-muted)]">
                      {b.city} · {formatDateTime(b.created_at)}
                    </p>
                  </div>
                  <Badge tone={statusTone(b.status)}>{b.status}</Badge>
                </div>
              ))}
            </div>
          )}
        </Panel>
      </div>
    </div>
  );
}
