"use client";

import { useState } from "react";
import type { CategoryBreakdown, TimeseriesPoint } from "@/lib/types";

const STATUS_COLORS: Record<string, string> = {
  COMPLETED: "#2f6b47",
  IN_PROGRESS: "#4e7a5e",
  ACCEPTED: "#6b8f74",
  REQUESTED: "#8f7d4f",
  MATCHING: "#a48f5c",
  OFFERED: "#b89f68",
  CANCELLED: "#a64538",
  REJECTED: "#8a5a52",
  EXPIRED: "#8c887e",
  DISPUTED: "#7a2f26",
};

function shortDate(iso: string): string {
  const d = new Date(`${iso}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString(undefined, { month: "short", day: "numeric", timeZone: "UTC" });
}

export function BookingStatusDonut({
  counts,
  total,
}: {
  counts: Record<string, number>;
  total: number;
}) {
  const entries = Object.entries(counts)
    .filter(([, v]) => v > 0)
    .sort((a, b) => b[1] - a[1]);

  if (total === 0 || entries.length === 0) {
    return (
      <div className="flex h-48 items-center justify-center text-xs text-[var(--ink-muted)]">
        No bookings recorded yet. Status distribution will appear here automatically.
      </div>
    );
  }

  const radius = 56;
  const circumference = 2 * Math.PI * radius;
  let offset = 0;

  return (
    <div className="flex flex-col sm:flex-row items-center gap-6">
      <div className="relative h-36 w-36 shrink-0">
        <svg viewBox="0 0 140 140" className="h-full w-full -rotate-90" role="img" aria-label="Booking status breakdown">
          <circle
            cx="70"
            cy="70"
            r={radius}
            fill="none"
            stroke="#e9e4da"
            strokeWidth="18"
          />
          {entries.map(([status, value]) => {
            const pct = value / total;
            const dash = pct * circumference;
            const currentOffset = offset;
            offset += dash;
            return (
              <circle
                key={status}
                cx="70"
                cy="70"
                r={radius}
                fill="none"
                stroke={STATUS_COLORS[status] || "#6f6a61"}
                strokeWidth="18"
                strokeDasharray={`${dash} ${circumference - dash}`}
                strokeDashoffset={-currentOffset}
              />
            );
          })}
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
          <span className="font-mono text-xl font-semibold text-[var(--ink-primary)]">{total}</span>
          <span className="text-[10px] uppercase tracking-wider text-[var(--ink-muted)]">
            Orders
          </span>
        </div>
      </div>

      <div className="flex-1 w-full space-y-2">
        {entries.map(([status, value]) => {
          const pct = ((value / total) * 100).toFixed(1);
          return (
            <div key={status} className="flex items-center justify-between gap-3 text-xs">
              <div className="flex items-center gap-2 min-w-0">
                <span
                  className="h-2.5 w-2.5 shrink-0 rounded-[2px]"
                  style={{ backgroundColor: STATUS_COLORS[status] || "#6f6a61" }}
                />
                <span className="truncate font-medium text-[var(--ink-secondary)]">
                  {status.replace(/_/g, " ")}
                </span>
              </div>
              <div className="flex items-center gap-2 font-mono shrink-0">
                <span className="font-semibold text-[var(--ink-primary)]">{value}</span>
                <span className="w-11 text-right text-[11px] text-[var(--ink-muted)]">{pct}%</span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function CategoryWorkerChart({ rows }: { rows: CategoryBreakdown[] }) {
  const maxWorkers = Math.max(1, ...rows.map((r) => r.total_workers));
  const hasAnyWorkers = rows.some((r) => r.total_workers > 0);

  if (rows.length === 0) {
    return (
      <p className="py-8 text-center text-xs text-[var(--ink-muted)]">
        No service categories configured.
      </p>
    );
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--ink-muted)]">
        <div className="flex items-center gap-4">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-[2px] bg-[#2f6b47]" />
            Verified workers
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-[2px] bg-[#b7c4b5]" />
            Unverified / pending
          </span>
        </div>
        {!hasAnyWorkers && <span>No workers linked to categories yet</span>}
      </div>

      <div className="space-y-2.5">
        {rows.map((row) => {
          const verifiedPct = (row.verified_workers / maxWorkers) * 100;
          const unverified = Math.max(0, row.total_workers - row.verified_workers);
          const unverifiedPct = (unverified / maxWorkers) * 100;
          return (
            <div key={row.category_id} className="space-y-1">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="truncate font-medium text-[var(--ink-primary)]">
                  {row.category_name}
                  <span className="ml-1.5 text-[11px] font-normal text-[var(--ink-muted)]">
                    ({row.service_count} services)
                  </span>
                </span>
                <span className="font-mono text-[11px] shrink-0 text-[var(--ink-secondary)]">
                  <strong>{row.total_workers}</strong> worker{row.total_workers === 1 ? "" : "s"}
                  {row.total_bookings > 0 ? ` · ${row.total_bookings} orders` : ""}
                </span>
              </div>
              <div className="h-3 w-full overflow-hidden rounded-[2px] bg-[#eee9df] flex">
                {row.verified_workers > 0 && (
                  <div
                    className="h-full bg-[#2f6b47] transition-all"
                    style={{ width: `${verifiedPct}%` }}
                    title={`${row.verified_workers} verified`}
                  />
                )}
                {unverified > 0 && (
                  <div
                    className="h-full bg-[#b7c4b5] transition-all"
                    style={{ width: `${unverifiedPct}%` }}
                    title={`${unverified} unverified/pending`}
                  />
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

type SeriesKey =
  | "bookings"
  | "signups";

export function ActivityTrendChart({ points }: { points: TimeseriesPoint[] }) {
  const [mode, setMode] = useState<SeriesKey>("bookings");
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  if (points.length === 0) {
    return (
      <p className="py-8 text-center text-xs text-[var(--ink-muted)]">No activity data available.</p>
    );
  }

  const maxVal = Math.max(
    1,
    ...points.map((p) =>
      mode === "bookings"
        ? Math.max(p.bookings_created, p.bookings_completed, p.bookings_cancelled)
        : Math.max(p.new_users, p.new_workers)
    )
  );

  const labelStep = Math.max(1, Math.ceil(points.length / 7));
  const activePoint = hoverIdx !== null ? points[hoverIdx] : null;
  const totalInRange = points.reduce(
    (acc, p) =>
      mode === "bookings"
        ? {
            a: acc.a + p.bookings_created,
            b: acc.b + p.bookings_completed,
            c: acc.c + p.bookings_cancelled,
          }
        : { a: acc.a + p.new_users, b: acc.b + p.new_workers, c: 0 },
    { a: 0, b: 0, c: 0 }
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-[4px] border border-[var(--border-strong)] bg-[var(--bg-canvas)] p-0.5 text-xs">
          <button
            type="button"
            onClick={() => setMode("bookings")}
            className={`rounded-[3px] px-3 py-1 font-medium cursor-pointer ${
              mode === "bookings"
                ? "bg-[var(--bg-surface)] text-[var(--ink-primary)] shadow-xs"
                : "text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
            }`}
          >
            Orders & Cancellations
          </button>
          <button
            type="button"
            onClick={() => setMode("signups")}
            className={`rounded-[3px] px-3 py-1 font-medium cursor-pointer ${
              mode === "signups"
                ? "bg-[var(--bg-surface)] text-[var(--ink-primary)] shadow-xs"
                : "text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
            }`}
          >
            User & Worker Signups
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-4 text-[11px] text-[var(--ink-secondary)]">
          {mode === "bookings" ? (
            <>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-[2px] bg-[#6e7d71]" />
                Created: <strong className="font-mono">{totalInRange.a}</strong>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-[2px] bg-[#2f6b47]" />
                Completed: <strong className="font-mono">{totalInRange.b}</strong>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-[2px] bg-[#a64538]" />
                Cancelled: <strong className="font-mono">{totalInRange.c}</strong>
              </span>
            </>
          ) : (
            <>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-[2px] bg-[#8f7d4f]" />
                New Users: <strong className="font-mono">{totalInRange.a}</strong>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-[2px] bg-[#2f6b47]" />
                New Workers: <strong className="font-mono">{totalInRange.b}</strong>
              </span>
            </>
          )}
        </div>
      </div>

      {/* Hover readout */}
      <div className="min-h-[20px] text-[11px] text-[var(--ink-muted)] font-mono">
        {activePoint ? (
          mode === "bookings" ? (
            <span>
              {shortDate(activePoint.bucket_date)} — Created: {activePoint.bookings_created} ·
              Completed: {activePoint.bookings_completed} · Cancelled:{" "}
              {activePoint.bookings_cancelled}
            </span>
          ) : (
            <span>
              {shortDate(activePoint.bucket_date)} — New users: {activePoint.new_users} · New
              workers: {activePoint.new_workers}
            </span>
          )
        ) : (
          <span>Hover a column to inspect exact figures for that date.</span>
        )}
      </div>

      {/* Bar chart */}
      <div className="relative h-48 w-full pt-2">
        {/* Horizontal gridlines */}
        <div className="pointer-events-none absolute inset-x-0 top-2 bottom-6 flex flex-col justify-between">
          {[maxVal, Math.ceil(maxVal / 2), 0].map((tick, idx) => (
            <div key={idx} className="flex items-center gap-2">
              <span className="w-6 text-right font-mono text-[10px] text-[var(--ink-muted)]">
                {tick}
              </span>
              <div className="flex-1 border-b border-dashed border-[var(--border-default)]" />
            </div>
          ))}
        </div>

        <div className="absolute left-8 right-0 top-2 bottom-6 flex items-end gap-[2px]">
          {points.map((p, idx) => {
            const bars =
              mode === "bookings"
                ? [
                    { v: p.bookings_created, c: "#6e7d71" },
                    { v: p.bookings_completed, c: "#2f6b47" },
                    { v: p.bookings_cancelled, c: "#a64538" },
                  ]
                : [
                    { v: p.new_users, c: "#8f7d4f" },
                    { v: p.new_workers, c: "#2f6b47" },
                  ];
            return (
              <div
                key={p.bucket_date}
                onMouseEnter={() => setHoverIdx(idx)}
                onMouseLeave={() => setHoverIdx(null)}
                className={`flex h-full flex-1 items-end justify-center gap-[1px] rounded-t-[2px] px-[1px] transition-colors ${
                  hoverIdx === idx ? "bg-[#eae4d8]" : ""
                }`}
              >
                {bars.map((b, bi) => (
                  <div
                    key={bi}
                    className="flex-1 rounded-t-[2px] transition-all"
                    style={{
                      height: b.v > 0 ? `${Math.max(4, (b.v / maxVal) * 100)}%` : "0%",
                      backgroundColor: b.c,
                    }}
                  />
                ))}
              </div>
            );
          })}
        </div>

        {/* X axis labels */}
        <div className="absolute left-8 right-0 bottom-0 flex justify-between font-mono text-[10px] text-[var(--ink-muted)]">
          {points.map((p, idx) => (
            <span key={p.bucket_date} className="flex-1 text-center truncate">
              {idx % labelStep === 0 || idx === points.length - 1 ? shortDate(p.bucket_date) : ""}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}
