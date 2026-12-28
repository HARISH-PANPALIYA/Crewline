"use client";

import { useCallback, useEffect, useState } from "react";
import { Download } from "lucide-react";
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
import { BRAND } from "@/config/brand";
import { apiFetch, formatDateTime, getActiveAccessToken } from "@/lib/api";
import type { PageResponse, VerificationItem } from "@/lib/types";

type StatusFilter = "ALL" | "PENDING_REVIEW" | "APPROVED" | "REJECTED";

export default function AdminVerificationsPage() {
  const [items, setItems] = useState<VerificationItem[]>([]);
  const [filter, setFilter] = useState<StatusFilter>("ALL");
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [decidingId, setDecidingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (st: StatusFilter) => {
    setLoading(true);
    setError(null);
    try {
      const qs = st === "ALL" ? "page_size=50" : `status=${st}&page_size=50`;
      const res = await apiFetch<PageResponse<VerificationItem>>(`/admin/verifications?${qs}`);
      setItems(res.items);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load verifications.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load(filter);
  }, [filter, load]);

  async function decide(id: string, decision: "APPROVED" | "REJECTED") {
    setDecidingId(id);
    setError(null);
    try {
      await apiFetch(`/admin/verifications/${id}/decision`, {
        method: "POST",
        body: JSON.stringify({
          decision,
          decision_notes:
            notes[id]?.trim() ||
            (decision === "APPROVED"
              ? "Verified by platform administrator."
              : "Documents did not meet verification requirements."),
        }),
      });
      await load(filter);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Decision failed.");
    } finally {
      setDecidingId(null);
    }
  }

  async function downloadDoc(docId: string, filename: string) {
    const token = await getActiveAccessToken();
    const res = await fetch(`${BRAND.apiUrl}/professionals/documents/${docId}/download`, {
      credentials: "include",
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    if (!res.ok) {
      setError("Could not download private document.");
      return;
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  }

  const tabs: { value: StatusFilter; label: string }[] = [
    { value: "ALL", label: "All" },
    { value: "PENDING_REVIEW", label: "Pending Review" },
    { value: "APPROVED", label: "Approved" },
    { value: "REJECTED", label: "Rejected" },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-editorial text-3xl">Worker Verification Queue</h1>
          <p className="mt-1 text-xs text-[var(--ink-muted)]">
            Privately review uploaded IDs, trade licenses, and certifications before granting Verified status.
          </p>
        </div>
        <div className="inline-flex rounded-[4px] border border-[var(--border-strong)] bg-[var(--bg-surface)] p-0.5 text-xs">
          {tabs.map((t) => (
            <button
              key={t.value}
              type="button"
              onClick={() => setFilter(t.value)}
              className={`rounded-[3px] px-3 py-1 font-medium cursor-pointer ${
                filter === t.value
                  ? "bg-[var(--accent)] text-white"
                  : "text-[var(--ink-secondary)] hover:bg-[var(--bg-subtle)]"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {error && <ErrorBanner message={error} onRetry={() => load(filter)} />}
      <Panel>
        {loading ? (
          <LoadingState />
        ) : items.length === 0 ? (
          <EmptyState
            title="No verification requests"
            description="When professionals upload ID or trade license documents, they will appear here for private review."
          />
        ) : (
          <div className="divide-y divide-[var(--border-default)]">
            {items.map((v) => (
              <div key={v.id} className="py-4 space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-semibold text-[var(--ink-primary)]">
                        {v.professional_name || `Pro ${v.professional_id.slice(0, 8)}`}
                      </span>
                      <Badge tone={statusTone(v.status)}>{v.status}</Badge>
                    </div>
                    <p className="mt-0.5 text-xs text-[var(--ink-muted)]">
                      {v.professional_email || `ID ${v.professional_id.slice(0, 8)}`}
                      {v.city ? ` · ${v.city}` : ""}
                      {` · Submitted ${formatDateTime(v.submitted_at)}`}
                    </p>
                  </div>
                  {v.status === "PENDING_REVIEW" && (
                    <div className="flex gap-2">
                      <Button
                        size="sm"
                        loading={decidingId === v.id}
                        onClick={() => decide(v.id, "APPROVED")}
                      >
                        Approve
                      </Button>
                      <Button
                        size="sm"
                        variant="danger"
                        disabled={decidingId === v.id}
                        onClick={() => decide(v.id, "REJECTED")}
                      >
                        Reject
                      </Button>
                    </div>
                  )}
                </div>

                {v.status === "PENDING_REVIEW" && (
                  <input
                    className={`${inputClass} text-xs py-1.5`}
                    placeholder="Optional decision note sent to worker..."
                    value={notes[v.id] || ""}
                    onChange={(e) => setNotes((prev) => ({ ...prev, [v.id]: e.target.value }))}
                  />
                )}

                {v.decision_notes && v.status !== "PENDING_REVIEW" && (
                  <p className="text-xs text-[var(--ink-secondary)]">
                    Note: <span className="italic">{v.decision_notes}</span>
                  </p>
                )}

                <div className="flex flex-wrap gap-2">
                  {v.documents.map((d) => (
                    <button
                      key={d.id}
                      onClick={() => downloadDoc(d.id, d.original_filename)}
                      className="inline-flex items-center gap-1.5 rounded-[3px] border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-2.5 py-1 text-xs hover:bg-[var(--bg-subtle)] cursor-pointer"
                    >
                      <Download className="h-3 w-3" />
                      {d.document_type}: {d.original_filename}
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </Panel>
    </div>
  );
}
