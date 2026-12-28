"use client";

import { useEffect, useState } from "react";
import {
  Badge,
  Button,
  EmptyState,
  ErrorBanner,
  LoadingState,
  Panel,
  statusTone,
} from "@/design-system/components";
import { apiFetch, formatDateTime } from "@/lib/api";
import type { DisputeItem, PageResponse, ReviewItem } from "@/lib/types";

export default function AdminDisputesPage() {
  const [disputes, setDisputes] = useState<DisputeItem[]>([]);
  const [reviews, setReviews] = useState<ReviewItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  async function load() {
    setLoading(true);
    try {
      const [d, r] = await Promise.all([
        apiFetch<PageResponse<DisputeItem>>("/disputes?page_size=50"),
        apiFetch<PageResponse<ReviewItem>>("/admin/reviews?page_size=50"),
      ]);
      setDisputes(d.items);
      setReviews(r.items);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load queue.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  async function resolveDispute(id: string, outcome: "COMPLETED" | "CANCELLED") {
    await apiFetch(`/disputes/${id}/resolve`, {
      method: "POST",
      body: JSON.stringify({
        status: "RESOLVED",
        resolution_notes: `Resolved by admin with booking marked ${outcome}.`,
        booking_outcome: outcome,
      }),
    });
    await load();
  }

  async function toggleReview(r: ReviewItem) {
    await apiFetch(`/reviews/${r.id}/moderate`, {
      method: "POST",
      body: JSON.stringify({
        hidden: !r.hidden_at,
        reason: r.hidden_at ? "Restored after review" : "Hidden by moderation",
      }),
    });
    await load();
  }

  if (loading) return <LoadingState />;

  return (
    <div className="space-y-6">
      <div className="border-b border-[var(--border-default)] pb-4"><p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--teal)]">Administration</p><h1 className="mt-1 font-editorial text-3xl">Disputes &amp; Review Moderation</h1></div>
      {error && <ErrorBanner message={error} onRetry={load} />}

      <Panel title={`Disputes (${disputes.length})`}>
        {disputes.length === 0 ? (
          <EmptyState title="No disputes open" description="Escalated booking disputes appear here." />
        ) : (
          <div className="divide-y divide-[var(--border-default)]">
            {disputes.map((d) => (
              <div key={d.id} className="py-4 space-y-2 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Badge tone={statusTone(d.status)}>{d.status}</Badge>
                    <span className="font-mono">{d.reason_code}</span>
                    <span className="text-[var(--ink-muted)]">{formatDateTime(d.created_at)}</span>
                  </div>
                  {["OPEN", "UNDER_REVIEW"].includes(d.status) && (
                    <div className="flex gap-2">
                      <Button size="sm" variant="secondary" onClick={() => resolveDispute(d.id, "COMPLETED")}>
                        Resolve Complete
                      </Button>
                      <Button size="sm" variant="danger" onClick={() => resolveDispute(d.id, "CANCELLED")}>
                        Resolve Cancel
                      </Button>
                    </div>
                  )}
                </div>
                <p className="text-[var(--ink-secondary)]">{d.description}</p>
              </div>
            ))}
          </div>
        )}
      </Panel>

      <Panel title={`Reviews (${reviews.length})`}>
        {reviews.length === 0 ? (
          <EmptyState title="No reviews submitted" description="Customer reviews appear here for moderation." />
        ) : (
          <div className="divide-y divide-[var(--border-default)] text-xs">
            {reviews.map((r) => (
              <div key={r.id} className="flex items-center justify-between gap-4 py-3">
                <div>
                  <span className="font-semibold">{r.rating}/5</span>
                  {r.hidden_at && <span className="ml-2"><Badge tone="danger">Hidden</Badge></span>}
                  <p className="text-[var(--ink-secondary)] mt-0.5">{r.comment || "(No comment)"}</p>
                </div>
                <Button size="sm" variant="ghost" onClick={() => toggleReview(r)}>
                  {r.hidden_at ? "Restore" : "Hide"}
                </Button>
              </div>
            ))}
          </div>
        )}
      </Panel>
    </div>
  );
}
