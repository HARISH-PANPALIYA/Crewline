"use client";

import { useEffect, useState } from "react";
import {
  Badge,
  EmptyState,
  ErrorBanner,
  inputClass,
  LoadingState,
  Panel,
  statusTone,
} from "@/design-system/components";
import { apiFetch, formatDateTime, formatMoneyMinor } from "@/lib/api";
import type { BookingDetail, PageResponse } from "@/lib/types";

const STATUSES = [
  "",
  "REQUESTED",
  "MATCHING",
  "OFFERED",
  "ACCEPTED",
  "IN_PROGRESS",
  "COMPLETED",
  "REJECTED",
  "CANCELLED",
  "EXPIRED",
  "DISPUTED",
];

export default function AdminBookingsPage() {
  const [items, setItems] = useState<BookingDetail[]>([]);
  const [statusFilter, setStatusFilter] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  async function load(filter = statusFilter) {
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams({ page_size: "50" });
      if (filter) qs.set("status", filter);
      const res = await apiFetch<PageResponse<BookingDetail>>(`/admin/bookings?${qs.toString()}`);
      setItems(res.items);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load bookings.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load("");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="border-b border-[var(--border-default)] pb-4"><p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--teal)]">Administration</p><h1 className="mt-1 font-editorial text-3xl">Bookings Oversight</h1></div>
        <select
          className={`${inputClass} w-48`}
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value);
            load(e.target.value);
          }}
        >
          {STATUSES.map((st) => (
            <option key={st || "ALL"} value={st}>
              {st || "All statuses"}
            </option>
          ))}
        </select>
      </div>
      {error && <ErrorBanner message={error} onRetry={() => load()} />}
      <Panel>
        {loading ? (
          <LoadingState />
        ) : items.length === 0 ? (
          <EmptyState
            title="No bookings found"
            description="No bookings match the selected status filter."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[var(--border-default)] text-[11px] uppercase tracking-wider text-[var(--ink-muted)]">
                <tr>
                  <th className="pb-2.5 pr-4">Ref</th>
                  <th className="pb-2.5 pr-4">Service</th>
                  <th className="pb-2.5 pr-4">City</th>
                  <th className="pb-2.5 pr-4">Professional</th>
                  <th className="pb-2.5 pr-4">Status</th>
                  <th className="pb-2.5 pr-4">Estimate</th>
                  <th className="pb-2.5">Created</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-default)]">
                {items.map((b) => (
                  <tr key={b.id}>
                    <td className="py-3 pr-4 font-mono">{b.reference_code}</td>
                    <td className="py-3 pr-4 font-medium">{b.service_name}</td>
                    <td className="py-3 pr-4">{b.city}</td>
                    <td className="py-3 pr-4">{b.professional_name || "Unassigned"}</td>
                    <td className="py-3 pr-4">
                      <Badge tone={statusTone(b.status)}>{b.status}</Badge>
                    </td>
                    <td className="py-3 pr-4 font-mono">
                      {formatMoneyMinor(b.quoted_amount_minor, b.currency_code)}
                    </td>
                    <td className="py-3 text-[var(--ink-muted)] whitespace-nowrap">
                      {formatDateTime(b.created_at)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
    </div>
  );
}
