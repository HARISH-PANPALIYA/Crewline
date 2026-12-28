"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Navigation } from "lucide-react";
import { LiveRouteMap } from "@/components/LiveRouteMap";
import { WorkerActiveToggle } from "@/components/WorkerActiveToggle";
import {
  Badge,
  BookingLifecycle,
  Button,
  EmptyState,
  ErrorBanner,
  LoadingState,
  NoticeBanner,
  PageHeader,
  Panel,
  StatTile,
  statusTone,
} from "@/design-system/components";
import { apiFetch, formatDateTime, formatMoneyMinor } from "@/lib/api";
import type { BookingDetail, PageResponse, ProProfile } from "@/lib/types";

export default function ProfessionalDashboardPage() {
  const [profile, setProfile] = useState<ProProfile | null>(null);
  const [needsProfile, setNeedsProfile] = useState(false);
  const [bookings, setBookings] = useState<BookingDetail[]>([]);
  const [routeBookingId, setRouteBookingId] = useState<string | null>(null);
  const [actingKey, setActingKey] = useState<string | null>(null);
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
    const key = `${bookingId}:${action}`;
    if (actingKey) return;
    setActingKey(key);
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
    } finally {
      setActingKey(null);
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
      <PageHeader
        eyebrow="Professional Console"
        title={
          <span className="inline-flex flex-wrap items-center gap-3">
            <span>{profile?.display_name}</span>
            {profile && (
              <Badge tone={statusTone(profile.verification_status)}>
                {profile.verification_status}
              </Badge>
            )}
          </span>
        }
        description={
          profile
            ? `${profile.completed_booking_count} completed jobs · ${
                profile.review_count > 0
                  ? `${profile.average_rating.toFixed(1)} rating (${profile.review_count} reviews)`
                  : "No reviews yet"
              }`
            : undefined
        }
        actions={
          <>
            {profile && (
              <WorkerActiveToggle
                isActive={profile.is_accepting_bookings}
                onChanged={(updated) => {
                  setProfile(updated);
                  setMsg(
                    updated.is_accepting_bookings
                      ? "You are now Active. Customers can find you and send job requests."
                      : "You are now Inactive. You are hidden from customer search and will not receive new job requests."
                  );
                }}
                onError={(text) => setError(text)}
              />
            )}
            <Link href="/professional/profile">
              <Button variant="secondary" size="sm">
                Edit profile
              </Button>
            </Link>
          </>
        }
      />

      <div className="grid gap-4 sm:grid-cols-3">
        <StatTile
          label="Incoming Requests"
          value={profile?.is_accepting_bookings ? offers.length : 0}
          tone="earth"
          hint={profile?.is_accepting_bookings ? "Awaiting your response" : "Paused while Inactive"}
        />
        <StatTile label="Active Jobs" value={active.length} tone="teal" hint="Accepted or in progress" />
        <StatTile label="Completed Jobs" value={completed.length} tone="accent" hint="Finished bookings" />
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

      <Panel title={`Incoming Requests (${profile?.is_accepting_bookings ? offers.length : 0})`}>
        {profile && !profile.is_accepting_bookings ? (
          <EmptyState
            title="You are currently Inactive"
            description="Switch your status toggle above to Active to appear in customer searches and view incoming job requests."
          />
        ) : offers.length === 0 ? (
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
                    {b.customer_name ? <strong>{b.customer_name}</strong> : "Customer"} ·{" "}
                    {b.address_line1}, {b.city} · {formatDateTime(b.scheduled_start)}
                  </p>
                  {b.description && (
                    <p className="mt-1 text-xs text-[var(--ink-muted)]">{b.description}</p>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <Button
                    size="sm"
                    loading={actingKey === `${b.id}:accept`}
                    disabled={Boolean(actingKey)}
                    onClick={() => act(b.id, "accept")}
                  >
                    Accept
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    loading={actingKey === `${b.id}:reject`}
                    disabled={Boolean(actingKey)}
                    onClick={() => act(b.id, "reject")}
                  >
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
              <div key={b.id} className="py-4 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs text-[var(--ink-muted)]">
                        {b.reference_code}
                      </span>
                      <span className="text-sm font-semibold">{b.service_name}</span>
                      <Badge tone={statusTone(b.status)}>{b.status}</Badge>
                    </div>
                    <p className="mt-1 text-xs text-[var(--ink-secondary)]">
                      {b.customer_name ? <strong>{b.customer_name}</strong> : "Customer"} ·{" "}
                      {b.address_line1}, {b.city} · Estimate:{" "}
                      {formatMoneyMinor(b.quoted_amount_minor, b.currency_code)}
                    </p>
                    <div className="mt-2">
                      <BookingLifecycle status={b.status} />
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() =>
                        setRouteBookingId((prev) => (prev === b.id ? null : b.id))
                      }
                    >
                      <Navigation className="h-3.5 w-3.5" />
                      {routeBookingId === b.id ? "Hide Route" : "Route & Distance"}
                    </Button>
                    {b.status === "ACCEPTED" && (
                      <Button
                        size="sm"
                        loading={actingKey === `${b.id}:start`}
                        disabled={Boolean(actingKey)}
                        onClick={() => act(b.id, "start")}
                      >
                        Start Work
                      </Button>
                    )}
                    {b.status === "IN_PROGRESS" && (
                      <Button
                        size="sm"
                        loading={actingKey === `${b.id}:complete`}
                        disabled={Boolean(actingKey)}
                        onClick={() => act(b.id, "complete")}
                      >
                        Mark Completed
                      </Button>
                    )}
                    <Button
                      variant="ghost"
                      size="sm"
                      loading={actingKey === `${b.id}:cancel`}
                      disabled={Boolean(actingKey)}
                      onClick={() => act(b.id, "cancel")}
                    >
                      Cancel
                    </Button>
                  </div>
                </div>
                {routeBookingId === b.id && (
                  <LiveRouteMap bookingId={b.id} viewerRole="professional" />
                )}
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
