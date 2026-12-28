"use client";

import { useEffect, useState } from "react";
import { Download } from "lucide-react";
import {
  Badge,
  Button,
  EmptyState,
  ErrorBanner,
  LoadingState,
  Panel,
  statusTone,
} from "@/design-system/components";
import { BRAND } from "@/config/brand";
import { apiFetch, formatDateTime, getAccessToken } from "@/lib/api";
import type { PageResponse, VerificationItem } from "@/lib/types";

export default function AdminVerificationsPage() {
  const [items, setItems] = useState<VerificationItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  async function load() {
    setLoading(true);
    try {
      const res = await apiFetch<PageResponse<VerificationItem>>("/admin/verifications?page_size=50");
      setItems(res.items);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load verifications.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  async function decide(id: string, decision: "APPROVED" | "REJECTED") {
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
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Decision failed.");
    }
  }

  async function downloadDoc(docId: string, filename: string) {
    const token = getAccessToken();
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

  return (
    <div className="space-y-6">
      <h1 className="font-editorial text-3xl">Verification Queue</h1>
      {error && <ErrorBanner message={error} onRetry={load} />}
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
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <Badge tone={statusTone(v.status)}>{v.status}</Badge>
                    <span className="font-mono text-xs text-[var(--ink-muted)]">
                      Pro {v.professional_id.slice(0, 8)}
                    </span>
                    <span className="text-xs text-[var(--ink-muted)]">
                      · {formatDateTime(v.submitted_at)}
                    </span>
                  </div>
                  {v.status === "PENDING_REVIEW" && (
                    <div className="flex gap-2">
                      <Button size="sm" onClick={() => decide(v.id, "APPROVED")}>
                        Approve
                      </Button>
                      <Button
                        size="sm"
                        variant="danger"
                        onClick={() => decide(v.id, "REJECTED")}
                      >
                        Reject
                      </Button>
                    </div>
                  )}
                </div>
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
