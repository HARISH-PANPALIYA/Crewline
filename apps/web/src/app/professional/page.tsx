"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import {
  Badge,
  Button,
  EmptyState,
  ErrorBanner,
  LoadingState,
  NoticeBanner,
  Panel,
  statusTone,
} from "@/design-system/components";
import { apiFetch, formatDateTime, formatMoneyMinor } from "@/lib/api";
import type { BookingDetail, PageResponse, ProProfile } from "@/lib/types";

export default function ProfessionalDashboardPage() {
  const [profile, setProfile] = useState<ProProfile | null>(null);
  const [needsProfile, setNeedsProfile] = useState(false);
  const [bookings, setBookings] = useState<BookingDetail[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  async function load() {
    setLoading(true);
    setError(null);
    try {
      const pro = await apiFetch<ProProfile>("/professionals/me");
      setProfile(pro);
      setNeedsProfile(false);
      const b = await apiFetch<PageResponse<BookingDetail>>(
        "/bookings/my?role_scope=professional&page_size=50"
      );
      setBookings(b.items);
    } catch (err) {
      if (err instanceof Error && err.message.toLowerCase().includes("not found")) {
        setNeedsProfile(true);
      } else {
        setError(err instanceof Error ? err.message : "Failed to load dashboard.");
      }
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  async function act(bookingId: string, action: "accept" | "reject" | "start" | "complete" | "cancel") {
    setError(null);
    setMsg(null);
    try {
      await apiFetch(`/bookings/${bookingId}/${action}`, {
        method: "POST",
        body: action === "accept" ? undefined : JSON.stringify({}),
      });
      setMsg(`Booking updated (${action}).`);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : `Action '${action}' failed.`);
    }
  }

  if (loading) return <LoadingState label="Loading professional workspace..." />;

  if (needsProfile) {
    return (
      <div className="space-y-6">
        <h1 className="font-editorial text-3xl">Welcome to your Professional Console</h1>
        <EmptyState
          title="Complete your professional profile first"
          description="Set your display name, city, offered services, service areas, availability, and verification documents to start receiving job offers."
          action={
            <Link href="/professional/profile">
              <Button>Set up profile</Button>
            </Link>
          }
        />
      </div>
    );
  }

  const offers = bookings.filter((b) => b.status === "OFFERED");
  const active = bookings.filter((b) => ["ACCEPTED", "IN_PROGRESS"].includes(b.status));
  const completed = bookings.filter((b) => b.status === "COMPLETED");

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex items-center gap-3">
            <h1 className="font-editorial text-3xl">{profile?.display_name}</h1>
            {profile && (
              <Badge tone={statusTone(profile.verification_status)}>
                {profile.verification_status}
              </Badge>
            )}
          </div>
          <p className="mt-1 text-sm text-[var(--ink-muted)]">
            {profile?.completed_booking_count ?? 0} completed jobs ·{" "}
            {profile && profile.review_count > 0
              ? `${profile.average_rating.toFixed(1)} rating (${profile.review_count})`
              : "No reviews yet"}
          </p>
        </div>
        <Link href="/professional/profile">
          <Button variant="secondary" size="sm">
            Edit profile
          </Button>
        </Link>
      </div>

      {profile && profile.verification_status !== "VERIFIED" && (
        <NoticeBanner title="Verification required for regulated services">
          Your status is currently <strong>{profile.verification_status}</strong>. Upload license or
          ID documents under{" "}
          <Link href="/professional/verification" className="underline">
            Verification
          </Link>{" "}
          so an administrator can review and approve your profile.
        </NoticeBanner>
      )}

      {error && <ErrorBanner message={error} onRetry={load} />}
      {msg && (
        <div className="rounded-[4px] border border-[#bdd9c7] bg-[var(--success-soft)] px-4 py-3 text-xs text-[var(--success)]">
          {msg}
        </div>
      )}

      <Panel title={`Incoming Requests (${offers.length})`}>
        {offers.length === 0 ? (
          <EmptyState
            title="No incoming job offers"
            description="When customers submit requests matching your services and coverage area, they will appear here."
          />
        ) : (
          <div className="divide-y divide-[var(--border-default)]">
            {offers.map((b) => (
              <div
                key={b.id}
                className="flex flex-wrap items-center justify-between gap-4 py-4"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs text-[var(--ink-muted)]">
                      {b.reference_code}
                    </span>
                    <span className="text-sm font-semibold">{b.service_name}</span>
                  </div>
                  <p className="mt-1 text-xs text-[var(--ink-secondary)]">
                    {b.address_line1}, {b.city} · {formatDateTime(b.scheduled_start)}
                  </p>
                  {b.description && (
                    <p className="mt-1 text-xs text-[var(--ink-muted)]">{b.description}</p>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <Button size="sm" onClick={() => act(b.id, "accept")}>
                    Accept
                  </Button>
                  <Button variant="secondary" size="sm" onClick={() => act(b.id, "reject")}>
                    Decline
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </Panel>

      <Panel title={`Active Bookings (${active.length})`}>
        {active.length === 0 ? (
          <EmptyState
            title="No active bookings"
            description="Accepted jobs and work in progress will appear here."
          />
        ) : (
          <div className="divide-y divide-[var(--border-default)]">
            {active.map((b) => (
              <div
                key={b.id}
                className="flex flex-wrap items-center justify-between gap-4 py-4"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs text-[var(--ink-muted)]">
                      {b.reference_code}
                    </span>
                    <span className="text-sm font-semibold">{b.service_name}</span>
                    <Badge tone={statusTone(b.status)}>{b.status}</Badge>
                  </div>
                  <p className="mt-1 text-xs text-[var(--ink-secondary)]">
                    {b.address_line1}, {b.city} · Estimate:{" "}
                    {formatMoneyMinor(b.quoted_amount_minor, b.currency_code)}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  {b.status === "ACCEPTED" && (
                    <Button size="sm" onClick={() => act(b.id, "start")}>
                      Start Work
                    </Button>
                  )}
                  {b.status === "IN_PROGRESS" && (
                    <Button size="sm" onClick={() => act(b.id, "complete")}>
                      Mark Completed
                    </Button>
                  )}
                  <Button variant="ghost" size="sm" onClick={() => act(b.id, "cancel")}>
                    Cancel
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </Panel>

      {completed.length > 0 && (
        <Panel title={`Completed History (${completed.length})`}>
          <div className="divide-y divide-[var(--border-default)] text-xs">
            {completed.map((b) => (
              <div key={b.id} className="flex items-center justify-between py-2.5">
                <span>
                  <span className="font-mono text-[var(--ink-muted)] mr-2">{b.reference_code}</span>
                  {b.service_name} · {b.city}
                </span>
                <span className="text-[var(--ink-muted)]">{formatDateTime(b.updated_at)}</span>
              </div>
            ))}
          </div>
        </Panel>
      )}
    </div>
  );
}
