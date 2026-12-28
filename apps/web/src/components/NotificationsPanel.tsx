"use client";

import { useEffect, useState } from "react";
import {
  Badge,
  Button,
  EmptyState,
  ErrorBanner,
  LoadingState,
  Panel,
} from "@/design-system/components";
import { apiFetch, formatDateTime } from "@/lib/api";
import type { NotificationItem, PageResponse } from "@/lib/types";

export function NotificationsPanel() {
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  async function load() {
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch<PageResponse<NotificationItem>>("/notifications?page_size=50");
      setItems(res.items);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load notifications.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  async function markAllRead() {
    await apiFetch("/notifications/read-all", { method: "POST" });
    await load();
  }

  async function markRead(id: string) {
    await apiFetch(`/notifications/${id}/read`, { method: "POST" });
    await load();
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="font-editorial text-3xl">Notifications</h1>
        {items.some((i) => !i.read_at) && (
          <Button variant="secondary" size="sm" onClick={markAllRead}>
            Mark all read
          </Button>
        )}
      </div>

      {error && <ErrorBanner message={error} onRetry={load} />}

      <Panel>
        {loading ? (
          <LoadingState />
        ) : items.length === 0 ? (
          <EmptyState
            title="You are all caught up"
            description="Booking updates, verification decisions, and account notifications will appear here."
          />
        ) : (
          <div className="divide-y divide-[var(--border-default)]">
            {items.map((n) => (
              <div key={n.id} className="flex items-start justify-between gap-4 py-4">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-medium">{n.title}</span>
                    {!n.read_at && <Badge tone="accent">Unread</Badge>}
                  </div>
                  <p className="text-xs text-[var(--ink-secondary)]">{n.body}</p>
                  <p className="text-[11px] text-[var(--ink-muted)]">
                    {formatDateTime(n.created_at)}
                  </p>
                </div>
                {!n.read_at && (
                  <Button variant="ghost" size="sm" onClick={() => markRead(n.id)}>
                    Mark read
                  </Button>
                )}
              </div>
            ))}
          </div>
        )}
      </Panel>
    </div>
  );
}
