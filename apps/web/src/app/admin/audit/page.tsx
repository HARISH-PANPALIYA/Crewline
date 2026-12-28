"use client";

import { useEffect, useState } from "react";
import {
  Button,
  EmptyState,
  ErrorBanner,
  Field,
  inputClass,
  LoadingState,
  Panel,
} from "@/design-system/components";
import { apiFetch, formatDateTime } from "@/lib/api";
import type { AuditLogItem, PageResponse, SystemSettingItem } from "@/lib/types";

export default function AdminAuditPage() {
  const [logs, setLogs] = useState<AuditLogItem[]>([]);
  const [settings, setSettings] = useState<SystemSettingItem[]>([]);
  const [weightsJson, setWeightsJson] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  async function load() {
    setLoading(true);
    try {
      const [l, s] = await Promise.all([
        apiFetch<PageResponse<AuditLogItem>>("/admin/audit-logs?page_size=40"),
        apiFetch<SystemSettingItem[]>("/admin/settings"),
      ]);
      setLogs(l.items);
      setSettings(s);
      const mw = s.find((item) => item.key === "matching_weights");
      if (mw) setWeightsJson(JSON.stringify(mw.value, null, 2));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load audit data.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  async function saveWeights(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setMsg(null);
    try {
      const parsed = JSON.parse(weightsJson);
      await apiFetch("/admin/settings/matching_weights", {
        method: "PUT",
        body: JSON.stringify({
          value: parsed,
          description: "Normalized weighting factors for deterministic matching engine.",
        }),
      });
      setMsg("Matching weights updated and Redis cache invalidated.");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Invalid JSON or save failed.");
    }
  }

  if (loading) return <LoadingState />;

  return (
    <div className="space-y-6">
      <div className="border-b border-[var(--border-default)] pb-4"><p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--teal)]">Administration</p><h1 className="mt-1 font-editorial text-3xl">Audit Logs &amp; System Settings</h1></div>
      {error && <ErrorBanner message={error} />}
      {msg && (
        <div className="rounded-[4px] border border-[#bdd9c7] bg-[var(--success-soft)] px-4 py-3 text-xs text-[var(--success)]">
          {msg}
        </div>
      )}

      <Panel
        title="Configurable Matching Weights"
        description="Updates take effect immediately across PostGIS search queries (weights are normalized automatically)."
      >
        <form onSubmit={saveWeights} className="space-y-3 max-w-md">
          <Field label="matching_weights (JSON)">
            <textarea
              className={`${inputClass} font-mono text-xs`}
              rows={7}
              value={weightsJson}
              onChange={(e) => setWeightsJson(e.target.value)}
            />
          </Field>
          <Button type="submit" size="sm">
            Save weights
          </Button>
          {settings.length === 0 && (
            <p className="text-xs text-[var(--ink-muted)]">No settings rows returned.</p>
          )}
        </form>
      </Panel>

      <Panel title="Immutable Audit Log">
        {logs.length === 0 ? (
          <EmptyState title="No audit events yet" description="Security and domain mutations are logged automatically." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[var(--border-default)] text-[11px] uppercase tracking-wider text-[var(--ink-muted)]">
                <tr>
                  <th className="pb-2 pr-4">Time</th>
                  <th className="pb-2 pr-4">Action</th>
                  <th className="pb-2 pr-4">Resource</th>
                  <th className="pb-2 pr-4">Role</th>
                  <th className="pb-2">Request ID</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-default)]">
                {logs.map((l) => (
                  <tr key={l.id}>
                    <td className="py-2 pr-4 whitespace-nowrap text-[var(--ink-muted)]">
                      {formatDateTime(l.created_at)}
                    </td>
                    <td className="py-2 pr-4 font-mono text-[var(--ink-primary)]">{l.action}</td>
                    <td className="py-2 pr-4 font-mono text-[var(--ink-secondary)]">
                      {l.resource_type}
                    </td>
                    <td className="py-2 pr-4">{l.actor_role || "—"}</td>
                    <td className="py-2 font-mono text-[11px] text-[var(--ink-muted)]">
                      {l.request_id?.slice(0, 12) || "—"}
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
