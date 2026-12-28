"use client";

import { useEffect, useState } from "react";
import { Navigation } from "lucide-react";
import { LiveRouteMap } from "@/components/LiveRouteMap";
import {
  Badge,
  BookingLifecycle,
  Button,
  EmptyState,
  ErrorBanner,
  Field,
  inputClass,
  LoadingState,
  PageHeader,
  Panel,
  statusTone,
} from "@/design-system/components";
import { apiFetch, formatDateTime, formatMoneyMinor } from "@/lib/api";
import type { BookingDetail, PageResponse } from "@/lib/types";

export default function CustomerBookingsPage() {
  const [bookings, setBookings] = useState<BookingDetail[]>([]);
  const [routeBookingId, setRouteBookingId] = useState<string | null>(null);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  const [reviewBookingId, setReviewBookingId] = useState<string | null>(null);
  const [rating, setRating] = useState("5");
  const [comment, setComment] = useState("");

  const [disputeBookingId, setDisputeBookingId] = useState<string | null>(null);
  const [disputeReason, setDisputeReason] = useState("QUALITY_ISSUE");
  const [disputeDesc, setDisputeDesc] = useState("");

  async function load() {
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch<PageResponse<BookingDetail>>(
        "/bookings/my?role_scope=customer&page_size=50"
      );
      setBookings(res.items);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load bookings.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  async function cancelBooking(id: string) {
    if (busyKey) return;
    setBusyKey(`cancel:${id}`);
    try {
      await apiFetch(`/bookings/${id}/cancel`, {
        method: "POST",
        body: JSON.stringify({ reason: "Cancelled by customer" }),
      });
      setMsg("Booking cancelled.");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not cancel booking.");
    } finally {
      setBusyKey(null);
    }
  }

  async function submitReview(e: React.FormEvent) {
    e.preventDefault();
    if (!reviewBookingId || busyKey) return;
    setBusyKey(`review:${reviewBookingId}`);
    try {
      await apiFetch("/reviews", {
        method: "POST",
        body: JSON.stringify({
          booking_id: reviewBookingId,
          rating: Number(rating),
          comment: comment || null,
        }),
      });
      setMsg("Review submitted.");
      setReviewBookingId(null);
      setComment("");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not submit review.");
    } finally {
      setBusyKey(null);
    }
  }

  async function submitDispute(e: React.FormEvent) {
    e.preventDefault();
    if (!disputeBookingId || busyKey) return;
    setBusyKey(`dispute:${disputeBookingId}`);
    try {
      await apiFetch("/disputes", {
        method: "POST",
        body: JSON.stringify({
          booking_id: disputeBookingId,
          reason_code: disputeReason,
          description: disputeDesc,
        }),
      });
      setMsg("Dispute submitted for administrator review.");
      setDisputeBookingId(null);
      setDisputeDesc("");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not open dispute.");
    } finally {
      setBusyKey(null);
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Customer Workspace"
        title="My Bookings"
        description="Track live booking progress, open the highlighted route map once accepted, leave verified reviews, or manage disputes."
      />

      {error && <ErrorBanner message={error} onRetry={load} />}
      {msg && (
        <div className="rounded-[4px] border border-[#bdd9c7] bg-[var(--success-soft)] px-4 py-3 text-xs text-[var(--success)]">
          {msg}
        </div>
      )}

      {loading ? (
        <LoadingState />
      ) : bookings.length === 0 ? (
        <EmptyState
          title="No bookings found"
          description="You have not submitted any service requests yet."
        />
      ) : (
        <div className="space-y-4">
          {bookings.map((b) => (
            <Panel
              key={b.id}
              title={`${b.reference_code} · ${b.service_name}`}
              description={`${b.address_line1}, ${b.city} · Created ${formatDateTime(b.created_at)}`}
              actions={<Badge tone={statusTone(b.status)}>{b.status}</Badge>}
            >
              <div className="space-y-4">
                <BookingLifecycle status={b.status} />
                <div className="flex flex-wrap gap-6 text-xs text-[var(--ink-secondary)]">
                  <span>
                    <strong>Assigned:</strong> {b.professional_name || "Awaiting acceptance"}
                  </span>
                  <span>
                    <strong>Estimate:</strong>{" "}
                    {formatMoneyMinor(b.quoted_amount_minor, b.currency_code)}
                  </span>
                  <span>
                    <strong>Scheduled:</strong> {formatDateTime(b.scheduled_start)}
                  </span>
                </div>
                {b.description && (
                  <p className="text-xs text-[var(--ink-secondary)] bg-[var(--bg-canvas)] p-3 rounded-[4px] border border-[var(--border-default)]">
                    {b.description}
                  </p>
                )}

                <div className="flex flex-wrap gap-2">
                  {["ACCEPTED", "IN_PROGRESS"].includes(b.status) && (
                    <Button
                      size="sm"
                      onClick={() =>
                        setRouteBookingId((prev) => (prev === b.id ? null : b.id))
                      }
                    >
                      <Navigation className="h-3.5 w-3.5" />
                      {routeBookingId === b.id ? "Hide Route Map" : "Track Worker & Route"}
                    </Button>
                  )}
                  {["REQUESTED", "MATCHING", "OFFERED", "ACCEPTED"].includes(b.status) && (
                    <Button
                      variant="secondary"
                      size="sm"
                      loading={busyKey === `cancel:${b.id}`}
                      disabled={Boolean(busyKey)}
                      onClick={() => cancelBooking(b.id)}
                    >
                      Cancel booking
                    </Button>
                  )}
                  {b.status === "COMPLETED" && (
                    <Button size="sm" onClick={() => setReviewBookingId(b.id)}>
                      Leave review
                    </Button>
                  )}
                  {["ACCEPTED", "IN_PROGRESS", "COMPLETED"].includes(b.status) && (
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => setDisputeBookingId(b.id)}
                    >
                      Open dispute
                    </Button>
                  )}
                </div>

                {["ACCEPTED", "IN_PROGRESS"].includes(b.status) &&
                  routeBookingId === b.id && (
                    <LiveRouteMap bookingId={b.id} viewerRole="customer" />
                  )}

                {reviewBookingId === b.id && (
                  <form
                    onSubmit={submitReview}
                    className="space-y-3 border-t border-[var(--border-default)] pt-4"
                  >
                    <Field label="Rating (1-5)">
                      <select
                        className={inputClass}
                        value={rating}
                        onChange={(e) => setRating(e.target.value)}
                      >
                        {["5", "4", "3", "2", "1"].map((r) => (
                          <option key={r} value={r}>
                            {r} stars
                          </option>
                        ))}
                      </select>
                    </Field>
                    <Field label="Comment">
                      <textarea
                        className={inputClass}
                        rows={2}
                        value={comment}
                        onChange={(e) => setComment(e.target.value)}
                      />
                    </Field>
                    <div className="flex gap-2">
                      <Button
                        type="submit"
                        size="sm"
                        loading={busyKey === `review:${b.id}`}
                        disabled={Boolean(busyKey)}
                      >
                        Submit review
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => setReviewBookingId(null)}
                      >
                        Cancel
                      </Button>
                    </div>
                  </form>
                )}

                {disputeBookingId === b.id && (
                  <form
                    onSubmit={submitDispute}
                    className="space-y-3 border-t border-[var(--border-default)] pt-4"
                  >
                    <Field label="Reason code">
                      <select
                        className={inputClass}
                        value={disputeReason}
                        onChange={(e) => setDisputeReason(e.target.value)}
                      >
                        <option value="QUALITY_ISSUE">Quality issue</option>
                        <option value="NO_SHOW">No show</option>
                        <option value="PRICING_DISPUTE">Pricing dispute</option>
                        <option value="OTHER">Other</option>
                      </select>
                    </Field>
                    <Field label="Details (min 10 chars)">
                      <textarea
                        className={inputClass}
                        rows={2}
                        required
                        minLength={10}
                        value={disputeDesc}
                        onChange={(e) => setDisputeDesc(e.target.value)}
                      />
                    </Field>
                    <div className="flex gap-2">
                      <Button
                        type="submit"
                        variant="danger"
                        size="sm"
                        loading={busyKey === `dispute:${b.id}`}
                        disabled={Boolean(busyKey)}
                      >
                        Submit dispute
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => setDisputeBookingId(null)}
                      >
                        Cancel
                      </Button>
                    </div>
                  </form>
                )}

                {b.history.length > 0 && (
                  <details className="border-t border-[var(--border-default)] pt-3">
                    <summary className="text-xs font-medium text-[var(--ink-secondary)] cursor-pointer">
                      Status timeline ({b.history.length} events)
                    </summary>
                    <ul className="mt-2 space-y-1.5 text-xs text-[var(--ink-muted)]">
                      {b.history.map((h) => (
                        <li key={h.id} className="flex flex-wrap justify-between gap-2">
                          <span>
                            <span className="font-mono text-[var(--ink-primary)]">
                              {h.to_status}
                            </span>
                            {h.reason ? ` — ${h.reason}` : ""}
                          </span>
                          <span>{formatDateTime(h.created_at)}</span>
                        </li>
                      ))}
                    </ul>
                  </details>
                )}
              </div>
            </Panel>
          ))}
        </div>
      )}
    </div>
  );
}
