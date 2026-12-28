"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  CheckCircle2,
  Download,
  FileCheck2,
  Search,
  Star,
  X,
} from "lucide-react";
import {
  ActivityTrendChart,
  BookingStatusDonut,
  CategoryWorkerChart,
} from "@/components/AnalyticsCharts";
import { BRAND } from "@/config/brand";
import {
  Badge,
  Button,
  EmptyState,
  ErrorBanner,
  inputClass,
  LoadingState,
  Panel,
  statusTone,
} from "@/design-system/components";
import {
  apiFetch,
  formatDateTime,
  formatMoneyMinor,
  getActiveAccessToken,
} from "@/lib/api";
import type { AdminAnalytics } from "@/lib/types";

type WindowDays = 7 | 30 | 90 | 365;
type WorkerSortKey = "earnings" | "completed" | "cancelled" | "rating" | "name";

export default function AdminOverviewPage() {
  const [days, setDays] = useState<WindowDays>(30);
  const [data, setData] = useState<AdminAnalytics | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [decidingId, setDecidingId] = useState<string | null>(null);
  const [workerSearch, setWorkerSearch] = useState("");
  const [workerSort, setWorkerSort] = useState<WorkerSortKey>("earnings");
  const [exporting, setExporting] = useState<string | null>(null);

  const load = useCallback(async (windowDays: WindowDays) => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch<AdminAnalytics>(`/admin/analytics?days=${windowDays}`);
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load admin analytics.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load(days);
  }, [days, load]);

  async function decideVerification(id: string, decision: "APPROVED" | "REJECTED") {
    setDecidingId(id);
    setError(null);
    setFeedback(null);
    try {
      await apiFetch(`/admin/verifications/${id}/decision`, {
        method: "POST",
        body: JSON.stringify({
          decision,
          decision_notes:
            decision === "APPROVED"
              ? "Verified by platform administrator."
              : "Documents did not meet verification requirements.",
        }),
      });
      setFeedback(`Verification request ${decision.toLowerCase()}.`);
      await load(days);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save verification decision.");
    } finally {
      setDecidingId(null);
    }
  }

  async function downloadDoc(docId: string, filename: string) {
    try {
      const token = await getActiveAccessToken();
      const res = await fetch(`${BRAND.apiUrl}/professionals/documents/${docId}/download`, {
        credentials: "include",
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (!res.ok) {
        setError("Could not download private verification document.");
        return;
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = filename;
      a.click();
      URL.revokeObjectURL(url);
    } catch {
      setError("Download failed.");
    }
  }

  async function exportCsv(dataset: "workers" | "categories" | "bookings") {
    setExporting(dataset);
    setError(null);
    try {
      const token = await getActiveAccessToken();
      const res = await fetch(`${BRAND.apiUrl}/admin/analytics/export?dataset=${dataset}`, {
        credentials: "include",
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (!res.ok) throw new Error("Export failed.");
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `crewline-${dataset}.csv`;
      a.click();
      URL.revokeObjectURL(url);
      setFeedback(`Exported ${dataset} CSV report.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not export CSV.");
    } finally {
      setExporting(null);
    }
  }

  const filteredWorkers = useMemo(() => {
    if (!data) return [];
    const q = workerSearch.trim().toLowerCase();
    const list = q
      ? data.worker_performance.filter(
          (w) =>
            w.display_name.toLowerCase().includes(q) ||
            w.email.toLowerCase().includes(q) ||
            w.city.toLowerCase().includes(q) ||
            w.primary_categories.some((c) => c.toLowerCase().includes(q))
        )
      : [...data.worker_performance];

    list.sort((a, b) => {
      if (workerSort === "earnings") {
        return (
          b.captured_net_earnings_minor - a.captured_net_earnings_minor ||
          b.completed_quoted_minor - a.completed_quoted_minor
        );
      }
      if (workerSort === "completed") return b.completed_bookings - a.completed_bookings;
      if (workerSort === "cancelled") return b.cancelled_bookings - a.cancelled_bookings;
      if (workerSort === "rating") return b.average_rating - a.average_rating;
      return a.display_name.localeCompare(b.display_name);
    });
    return list;
  }, [data, workerSearch, workerSort]);

  if (loading && !data) return <LoadingState label="Loading live analytics from PostgreSQL..." />;
  if (error && !data) return <ErrorBanner message={error} onRetry={() => load(days)} />;
  if (!data) return null;

  const s = data.summary;
  const money = (minor: number, currency = s.currency_code) =>
    formatMoneyMinor(minor, currency);

  const windowOptions: { value: WindowDays; label: string }[] = [
    { value: 7, label: "7D" },
    { value: 30, label: "30D" },
    { value: 90, label: "90D" },
    { value: 365, label: "1Y" },
  ];

  return (
    <div className="space-y-6">
      {/* Header + Controls */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <h1 className="font-editorial text-3xl text-[var(--ink-primary)]">
            Admin Operations & Analytics
          </h1>
          <p className="mt-1 text-sm text-[var(--ink-muted)]">
            Live database metrics across workers, document verifications, earnings, and cancellations.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-[4px] border border-[var(--border-strong)] bg-[var(--bg-surface)] p-0.5 text-xs">
            {windowOptions.map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => setDays(opt.value)}
                className={`rounded-[3px] px-2.5 py-1 font-medium cursor-pointer ${
                  days === opt.value
                    ? "bg-[var(--accent)] text-white"
                    : "text-[var(--ink-secondary)] hover:bg-[var(--bg-subtle)]"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <Button
            size="sm"
            variant="secondary"
            loading={exporting === "workers"}
            onClick={() => exportCsv("workers")}
          >
            <Download className="h-3.5 w-3.5 mr-1.5" />
            Workers CSV
          </Button>
          <Button
            size="sm"
            variant="secondary"
            loading={exporting === "categories"}
            onClick={() => exportCsv("categories")}
          >
            <Download className="h-3.5 w-3.5 mr-1.5" />
            Categories CSV
          </Button>
          <Button
            size="sm"
            variant="secondary"
            loading={exporting === "bookings"}
            onClick={() => exportCsv("bookings")}
          >
            <Download className="h-3.5 w-3.5 mr-1.5" />
            Orders CSV
          </Button>
        </div>
      </div>

      {error && <ErrorBanner message={error} onRetry={() => load(days)} />}
      {feedback && (
        <div
          role="status"
          className="flex items-center justify-between gap-2 rounded-[4px] border border-[#bdd9c7] bg-[var(--success-soft)] px-4 py-2.5 text-xs font-medium text-[var(--success)]"
        >
          <span className="inline-flex items-center gap-1.5">
            <CheckCircle2 className="h-3.5 w-3.5" />
            {feedback}
          </span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="cursor-pointer opacity-70 hover:opacity-100"
            aria-label="Dismiss"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Primary KPI Grid */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard
          label="Total Worker Income (Captured)"
          value={money(s.total_worker_earnings_minor)}
          note={
            s.payments_enabled
              ? `Gross ${money(s.total_gross_captured_minor)} · Fee ${money(s.total_platform_fee_minor)}`
              : `Completed quoted value: ${money(s.total_completed_quoted_minor)} (live payments disabled)`
          }
          accent
        />
        <KpiCard
          label="Platform Fee & Refunds"
          value={money(s.total_platform_fee_minor)}
          note={`Refunded: ${money(s.total_refunded_minor)} · Cancelled quote value: ${money(s.total_cancelled_quoted_minor)}`}
        />
        <KpiCard
          label="Registered Workers"
          value={String(s.total_professionals)}
          note={`${s.verified_professionals} verified · ${s.pending_professionals} pending · ${s.unverified_professionals} unverified`}
          href="/admin/users"
          hrefLabel="Manage users →"
        />
        <KpiCard
          label="Pending Document Reviews"
          value={String(s.pending_verifications)}
          note={`${s.approved_verifications} approved · ${s.rejected_verifications} rejected`}
          href="/admin/verifications"
          hrefLabel="Open verification queue →"
          highlight={s.pending_verifications > 0}
        />
        <KpiCard
          label="Total Orders / Bookings"
          value={String(s.total_bookings)}
          note={`${s.completed_bookings} completed (${s.completion_rate_pct}%) · ${s.active_bookings} active`}
          href="/admin/bookings"
          hrefLabel="View all bookings →"
        />
        <KpiCard
          label="Cancelled Orders"
          value={String(s.cancelled_bookings)}
          note={`${s.cancellation_rate_pct}% cancellation rate · ${s.rejected_bookings} rejected · ${s.expired_bookings} expired`}
          danger={s.cancelled_bookings > 0}
        />
        <KpiCard
          label="Total Users"
          value={String(s.total_users)}
          note={`${s.active_users} active · ${s.new_users_in_window} joined last ${s.window_days}d · ${s.suspended_users} suspended`}
        />
        <KpiCard
          label="Quality & Disputes"
          value={s.total_reviews > 0 ? `${s.average_platform_rating.toFixed(1)} ★` : "—"}
          note={`${s.total_reviews} reviews · ${s.open_disputes} open disputes · ${s.total_services} services`}
          href="/admin/disputes"
          hrefLabel="Disputes & reviews →"
        />
      </div>

      {/* Pending Document Verification Requests (Actionable right on dashboard) */}
      <Panel
        title={`Worker Document Verification Requests (${s.pending_verifications} pending)`}
        actions={
          <Link href="/admin/verifications" className="text-xs text-[var(--accent)] hover:underline">
            View full history →
          </Link>
        }
      >
        {data.pending_verification_queue.length === 0 ? (
          <EmptyState
            title="All caught up"
            description="When workers upload government ID, licenses, or certifications for verification, they will appear right here for document review and approval."
          />
        ) : (
          <div className="divide-y divide-[var(--border-default)]">
            {data.pending_verification_queue.map((item) => (
              <div key={item.id} className="py-4 space-y-2.5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <FileCheck2 className="h-4 w-4 text-[var(--accent)]" />
                      <span className="text-sm font-semibold text-[var(--ink-primary)]">
                        {item.professional_name || `Worker ${item.professional_id.slice(0, 8)}`}
                      </span>
                      <Badge tone={statusTone(item.status)}>{item.status}</Badge>
                    </div>
                    <p className="mt-0.5 text-xs text-[var(--ink-muted)]">
                      {item.professional_email || ""}
                      {item.city ? ` · ${item.city}` : ""}
                      {` · Submitted ${formatDateTime(item.submitted_at)}`}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Button
                      size="sm"
                      loading={decidingId === item.id}
                      onClick={() => decideVerification(item.id, "APPROVED")}
                    >
                      Approve
                    </Button>
                    <Button
                      size="sm"
                      variant="danger"
                      disabled={decidingId === item.id}
                      onClick={() => decideVerification(item.id, "REJECTED")}
                    >
                      Reject
                    </Button>
                  </div>
                </div>
                {item.documents.length > 0 && (
                  <div className="flex flex-wrap gap-2">
                    {item.documents.map((doc) => (
                      <button
                        key={doc.id}
                        type="button"
                        onClick={() => downloadDoc(doc.id, doc.original_filename)}
                        className="inline-flex items-center gap-1.5 rounded-[3px] border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-2.5 py-1 text-xs hover:bg-[var(--bg-subtle)] cursor-pointer"
                      >
                        <Download className="h-3 w-3" />
                        {doc.document_type}: {doc.original_filename}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </Panel>

      {/* Activity Trend Chart + Booking Outcome Donut */}
      <div className="grid gap-6 xl:grid-cols-3">
        <div className="xl:col-span-2">
          <Panel title={`Activity Trend (Last ${days} Days)`}>
            <ActivityTrendChart points={data.timeseries} />
          </Panel>
        </div>
        <Panel title="Order Outcomes">
          <BookingStatusDonut counts={data.bookings_by_status} total={s.total_bookings} />
        </Panel>
      </div>

      {/* Category Distribution Chart + Table */}
      <div className="grid gap-6 xl:grid-cols-2">
        <Panel title={`Workers by Blue-Collar Category (${s.total_categories} categories)`}>
          <CategoryWorkerChart rows={data.workers_by_category} />
        </Panel>

        <Panel title="Category Revenue & Order Analysis">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[var(--border-default)] text-[11px] uppercase tracking-wider text-[var(--ink-muted)]">
                <tr>
                  <th className="py-2 pr-3 font-medium">Category</th>
                  <th className="py-2 px-2 text-right font-medium">Workers</th>
                  <th className="py-2 px-2 text-right font-medium">Orders</th>
                  <th className="py-2 px-2 text-right font-medium">Cancelled</th>
                  <th className="py-2 pl-2 text-right font-medium">Earned / Quoted</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-default)]">
                {data.workers_by_category.map((c) => (
                  <tr key={c.category_id} className="hover:bg-[var(--bg-canvas)]">
                    <td className="py-2 pr-3 font-medium text-[var(--ink-primary)]">
                      {c.category_name}
                    </td>
                    <td className="py-2 px-2 text-right font-mono">
                      {c.total_workers}
                      <span className="text-[var(--ink-muted)]"> ({c.verified_workers}v)</span>
                    </td>
                    <td className="py-2 px-2 text-right font-mono">
                      {c.total_bookings}
                      <span className="text-[var(--ink-muted)]"> ({c.completed_bookings}✓)</span>
                    </td>
                    <td className="py-2 px-2 text-right font-mono text-[var(--danger)]">
                      {c.cancelled_bookings}
                    </td>
                    <td className="py-2 pl-2 text-right font-mono">
                      {c.captured_earnings_minor > 0
                        ? money(c.captured_earnings_minor)
                        : money(c.quoted_value_minor)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>
      </div>

      {/* Per-Worker Earnings & Performance Ledger */}
      <Panel
        title={`Worker Earnings & Performance Ledger (${filteredWorkers.length})`}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--ink-muted)]" />
              <input
                value={workerSearch}
                onChange={(e) => setWorkerSearch(e.target.value)}
                placeholder="Search worker, city, trade..."
                className={`${inputClass} pl-8 py-1.5 text-xs w-52`}
              />
            </div>
            <select
              value={workerSort}
              onChange={(e) => setWorkerSort(e.target.value as WorkerSortKey)}
              className={`${inputClass} py-1.5 text-xs w-auto`}
              aria-label="Sort workers"
            >
              <option value="earnings">Sort: Earnings</option>
              <option value="completed">Sort: Completed Orders</option>
              <option value="cancelled">Sort: Cancellations</option>
              <option value="rating">Sort: Rating</option>
              <option value="name">Sort: Name</option>
            </select>
          </div>
        }
      >
        {filteredWorkers.length === 0 ? (
          <EmptyState
            title="No workers match"
            description={
              data.worker_performance.length === 0
                ? "Registered workers and their real earnings, completed orders, and cancellations will appear here."
                : "Try clearing your search filter."
            }
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[var(--border-default)] text-[11px] uppercase tracking-wider text-[var(--ink-muted)]">
                <tr>
                  <th className="py-2.5 pr-3 font-medium">Worker</th>
                  <th className="py-2.5 px-2 font-medium">Categories</th>
                  <th className="py-2.5 px-2 font-medium">Verification</th>
                  <th className="py-2.5 px-2 text-right font-medium">Completed</th>
                  <th className="py-2.5 px-2 text-right font-medium">Cancelled</th>
                  <th className="py-2.5 px-2 text-right font-medium">Rating</th>
                  <th className="py-2.5 px-2 text-right font-medium">Quoted Value</th>
                  <th className="py-2.5 pl-2 text-right font-medium">Net Earnings</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-default)]">
                {filteredWorkers.map((w) => (
                  <tr key={w.professional_id} className="hover:bg-[var(--bg-canvas)]">
                    <td className="py-2.5 pr-3">
                      <div className="font-medium text-[var(--ink-primary)]">{w.display_name}</div>
                      <div className="text-[11px] text-[var(--ink-muted)]">
                        {w.email}
                        {w.city ? ` · ${w.city}` : ""}
                      </div>
                    </td>
                    <td className="py-2.5 px-2 text-[11px] text-[var(--ink-secondary)]">
                      {w.primary_categories.length > 0
                        ? w.primary_categories.join(", ")
                        : `${w.service_count} services`}
                    </td>
                    <td className="py-2.5 px-2">
                      <Badge tone={statusTone(w.verification_status)}>
                        {w.verification_status}
                      </Badge>
                    </td>
                    <td className="py-2.5 px-2 text-right font-mono">
                      {w.completed_bookings}
                      {w.active_bookings > 0 && (
                        <span className="text-[var(--ink-muted)]"> (+{w.active_bookings})</span>
                      )}
                    </td>
                    <td className="py-2.5 px-2 text-right font-mono">
                      <span className={w.cancelled_bookings > 0 ? "text-[var(--danger)]" : ""}>
                        {w.cancelled_bookings}
                      </span>
                      {w.total_bookings > 0 && (
                        <span className="text-[var(--ink-muted)]">
                          {" "}
                          ({w.cancellation_rate_pct}%)
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 px-2 text-right font-mono">
                      {w.review_count > 0 ? (
                        <span className="inline-flex items-center gap-1 justify-end">
                          <Star className="h-3 w-3 text-[#9b7a2f] fill-[#9b7a2f]" />
                          {w.average_rating.toFixed(1)}
                        </span>
                      ) : (
                        <span className="text-[var(--ink-muted)]">—</span>
                      )}
                    </td>
                    <td className="py-2.5 px-2 text-right font-mono text-[var(--ink-secondary)]">
                      {money(w.completed_quoted_minor, w.currency_code)}
                    </td>
                    <td className="py-2.5 pl-2 text-right font-mono font-semibold text-[var(--ink-primary)]">
                      {money(w.captured_net_earnings_minor, w.currency_code)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>

      {/* Top Services + Operational Health */}
      <div className="grid gap-6 xl:grid-cols-3">
        <div className="xl:col-span-2">
          <Panel title="Top Blue-Collar Services">
            {data.top_services.length === 0 ? (
              <p className="text-xs text-[var(--ink-muted)]">No services configured yet.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-[var(--border-default)] text-[11px] uppercase tracking-wider text-[var(--ink-muted)]">
                    <tr>
                      <th className="py-2 pr-3 font-medium">Service</th>
                      <th className="py-2 px-2 font-medium">Category</th>
                      <th className="py-2 px-2 text-right font-medium">Workers</th>
                      <th className="py-2 px-2 text-right font-medium">Orders</th>
                      <th className="py-2 px-2 text-right font-medium">Cancelled</th>
                      <th className="py-2 pl-2 text-right font-medium">Quoted Value</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-default)]">
                    {data.top_services.map((svc) => (
                      <tr key={svc.service_id}>
                        <td className="py-2 pr-3 font-medium text-[var(--ink-primary)]">
                          {svc.service_name}
                        </td>
                        <td className="py-2 px-2 text-[var(--ink-muted)]">{svc.category_name}</td>
                        <td className="py-2 px-2 text-right font-mono">{svc.worker_count}</td>
                        <td className="py-2 px-2 text-right font-mono">
                          {svc.total_bookings}
                          <span className="text-[var(--ink-muted)]"> ({svc.completed_bookings}✓)</span>
                        </td>
                        <td className="py-2 px-2 text-right font-mono text-[var(--danger)]">
                          {svc.cancelled_bookings}
                        </td>
                        <td className="py-2 pl-2 text-right font-mono">
                          {money(svc.quoted_value_minor)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Panel>
        </div>

        <Panel title="System & Data Notes">
          <div className="space-y-3 text-xs text-[var(--ink-secondary)]">
            <div className="flex justify-between border-b border-[var(--border-default)] pb-2">
              <span className="text-[var(--ink-muted)]">Accepting Bookings</span>
              <span className="font-mono font-semibold">{s.accepting_professionals} workers</span>
            </div>
            <div className="flex justify-between border-b border-[var(--border-default)] pb-2">
              <span className="text-[var(--ink-muted)]">Catalog Size</span>
              <span className="font-mono">
                {s.total_categories} cat · {s.total_services} svc · {s.total_skills} skills
              </span>
            </div>
            <div className="flex justify-between border-b border-[var(--border-default)] pb-2">
              <span className="text-[var(--ink-muted)]">Outbox Queue</span>
              <span className="font-mono">
                {s.pending_outbox_events} pending · {s.failed_outbox_events} failed
              </span>
            </div>
            <div className="flex justify-between border-b border-[var(--border-default)] pb-2">
              <span className="text-[var(--ink-muted)]">Live Payments</span>
              <Badge tone={s.payments_enabled ? "success" : "neutral"}>
                {s.payments_enabled ? "ENABLED" : "DISABLED"}
              </Badge>
            </div>
            <p className="text-[11px] leading-relaxed text-[var(--ink-muted)] pt-1">
              Captured earnings reflect verified <code className="font-mono">CAPTURED</code>{" "}
              payment records only. Quoted value tracks agreed amounts on{" "}
              <code className="font-mono">COMPLETED</code> bookings while live payments remain
              disabled. Use the CSV buttons above for Excel, Power BI, or Python analysis.
            </p>
          </div>
        </Panel>
      </div>
    </div>
  );
}

function KpiCard({
  label,
  value,
  note,
  href,
  hrefLabel,
  accent,
  highlight,
  danger,
}: {
  label: string;
  value: string;
  note?: string;
  href?: string;
  hrefLabel?: string;
  accent?: boolean;
  highlight?: boolean;
  danger?: boolean;
}) {
  return (
    <div
      className={`card-interactive rounded-[8px] border p-5 ${
        highlight
          ? "border-[var(--warning-border)] bg-[var(--warning-soft)]/70"
          : accent
          ? "border-[var(--accent-border)] bg-[var(--accent-soft)]/70"
          : "border-[var(--border-default)] bg-[var(--bg-surface)]"
      }`}
    >
      <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
        {label}
      </div>
      <div
        className={`mt-2 font-mono text-2xl font-semibold ${
          danger ? "text-[var(--danger)]" : "text-[var(--ink-primary)]"
        }`}
      >
        {value}
      </div>
      {note && <p className="mt-1.5 text-[11px] leading-snug text-[var(--ink-muted)]">{note}</p>}
      {href && (
        <Link
          href={href}
          className="mt-2 inline-block text-xs font-medium text-[var(--accent)] hover:underline"
        >
          {hrefLabel || "Open →"}
        </Link>
      )}
    </div>
  );
}
