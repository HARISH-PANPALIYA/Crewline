"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Badge, ErrorBanner, LoadingState, Panel, statusTone } from "@/design-system/components";
import { apiFetch } from "@/lib/api";
import type { AdminOverview } from "@/lib/types";

export default function AdminOverviewPage() {
  const [data, setData] = useState<AdminOverview | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    apiFetch<AdminOverview>("/admin/overview")
      .then(setData)
      .catch((err) => setError(err instanceof Error ? err.message : "Failed to load overview."));
  }, []);

  if (error) return <ErrorBanner message={error} />;
  if (!data) return <LoadingState label="Loading live platform metrics..." />;

  const metrics = [
    { label: "Total Users", value: data.total_users, note: `${data.active_users} active · ${data.suspended_users} suspended` },
    { label: "Professionals", value: data.total_professionals, note: `${data.verified_professionals} verified` },
    { label: "Pending Verifications", value: data.pending_verifications, href: "/admin/verifications" },
    { label: "Catalog Services", value: data.total_services, note: `${data.total_categories} categories · ${data.total_skills} skills` },
    { label: "Total Bookings", value: data.total_bookings, href: "/admin/bookings" },
    { label: "Open Disputes", value: data.open_disputes, href: "/admin/disputes" },
    { label: "Reviews", value: data.total_reviews },
    { label: "Outbox Queue", value: data.pending_outbox_events, note: `${data.failed_outbox_events} failed` },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-editorial text-3xl">Operations Overview</h1>
        <p className="mt-1 text-sm text-[var(--ink-muted)]">
          Live counts queried directly from PostgreSQL. Zero simulated figures.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {metrics.map((m) => (
          <div
            key={m.label}
            className="rounded-[4px] border border-[var(--border-default)] bg-[var(--bg-surface)] p-5"
          >
            <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
              {m.label}
            </div>
            <div className="mt-2 font-mono text-3xl font-semibold text-[var(--ink-primary)]">
              {m.value}
            </div>
            {m.note && <p className="mt-1 text-[11px] text-[var(--ink-muted)]">{m.note}</p>}
            {m.href && (
              <Link href={m.href} className="mt-2 inline-block text-xs text-[var(--accent)] hover:underline">
                Review queue →
              </Link>
            )}
          </div>
        ))}
      </div>

      <Panel title="Bookings by Status">
        {Object.keys(data.bookings_by_status).length === 0 ? (
          <p className="text-xs text-[var(--ink-muted)]">No bookings recorded yet.</p>
        ) : (
          <div className="flex flex-wrap gap-3">
            {Object.entries(data.bookings_by_status).map(([st, count]) => (
              <div
                key={st}
                className="flex items-center gap-2 rounded-[4px] border border-[var(--border-default)] px-3 py-2 text-xs"
              >
                <Badge tone={statusTone(st)}>{st}</Badge>
                <span className="font-mono font-semibold">{count}</span>
              </div>
            ))}
          </div>
        )}
      </Panel>
    </div>
  );
}
