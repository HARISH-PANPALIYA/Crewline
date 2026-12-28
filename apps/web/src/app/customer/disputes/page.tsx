"use client";

import { useEffect, useState } from "react";
import {
  Badge,
  EmptyState,
  ErrorBanner,
  LoadingState,
  Panel,
  statusTone,
} from "@/design-system/components";
import { apiFetch, formatDateTime } from "@/lib/api";
import type { DisputeItem } from "@/lib/types";

export default function CustomerDisputesPage() {
  const [items, setItems] = useState<DisputeItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  async function load() {
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch<DisputeItem[]>("/disputes/my");
      setItems(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load disputes.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  return (
    <div className="space-y-6">
      <div>
        <div className="border-b border-[var(--border-default)] pb-4"><p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--earth)]">Customer Workspace</p><h1 className="mt-1 font-editorial text-3xl">My Disputes</h1></div>
        <p className="mt-1 text-sm text-[var(--ink-muted)]">
          Track disputes escalated from your bookings and view administrator decisions.
        </p>
      </div>
      {error && <ErrorBanner message={error} onRetry={load} />}
      <Panel>
        {loading ? (
          <LoadingState />
        ) : items.length === 0 ? (
          <EmptyState
            title="No disputes opened"
            description="If you ever encounter an issue with an accepted, in-progress, or completed booking, you can escalate it from My Bookings."
          />
        ) : (
          <div className="divide-y divide-[var(--border-default)]">
            {items.map((d) => (
              <div key={d.id} className="py-4 space-y-2 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Badge tone={statusTone(d.status)}>{d.status}</Badge>
                    <span className="font-mono">{d.reason_code}</span>
                  </div>
                  <span className="text-[var(--ink-muted)]">{formatDateTime(d.created_at)}</span>
                </div>
                <p className="text-[var(--ink-secondary)]">{d.description}</p>
                {d.resolution_notes && (
                  <p className="rounded-[4px] bg-[var(--bg-canvas)] border border-[var(--border-default)] p-2.5 text-[var(--ink-secondary)]">
                    <strong>Resolution:</strong> {d.resolution_notes}
                  </p>
                )}
              </div>
            ))}
          </div>
        )}
      </Panel>
    </div>
  );
}
