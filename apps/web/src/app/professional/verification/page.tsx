"use client";

import { useEffect, useState } from "react";
import { Upload } from "lucide-react";
import {
  Badge,
  Button,
  EmptyState,
  ErrorBanner,
  Field,
  inputClass,
  Panel,
  statusTone,
} from "@/design-system/components";
import { apiFetch, formatDateTime } from "@/lib/api";
import type { VerificationItem } from "@/lib/types";

export default function VerificationPage() {
  const [items, setItems] = useState<VerificationItem[]>([]);
  const [docType, setDocType] = useState("LICENSE");
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  async function load() {
    try {
      const res = await apiFetch<VerificationItem[]>("/professionals/me/verifications");
      setItems(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load verification history.");
    }
  }

  useEffect(() => {
    load();
  }, []);

  async function upload(e: React.FormEvent) {
    e.preventDefault();
    if (!file) return;
    setBusy(true);
    setError(null);
    setMsg(null);
    try {
      const fd = new FormData();
      fd.append("document_type", docType);
      fd.append("file", file);
      await apiFetch("/professionals/me/verifications/documents", {
        method: "POST",
        body: fd,
      });
      setMsg("Document uploaded securely and queued for administrator review.");
      setFile(null);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Upload failed.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="border-b border-[var(--border-default)] pb-4"><p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--accent)]">Professional Console</p><h1 className="mt-1 font-editorial text-3xl">Verification Documents</h1></div>
      {error && <ErrorBanner message={error} />}
      {msg && (
        <div className="rounded-[4px] border border-[#bdd9c7] bg-[var(--success-soft)] px-4 py-3 text-xs text-[var(--success)]">
          {msg}
        </div>
      )}

      <Panel
        title="Upload Document"
        description="Files are verified by magic-byte inspection (PDF, JPEG, PNG, WebP, max 5 MB) and stored privately."
      >
        <form onSubmit={upload} className="space-y-4 max-w-md">
          <Field label="Document type">
            <select
              className={inputClass}
              value={docType}
              onChange={(e) => setDocType(e.target.value)}
            >
              <option value="GOVERNMENT_ID">Government ID</option>
              <option value="LICENSE">Trade License</option>
              <option value="CERTIFICATION">Certification</option>
              <option value="INSURANCE">Insurance Certificate</option>
              <option value="PORTFOLIO">Portfolio Proof</option>
            </select>
          </Field>
          <Field label="File">
            <input
              type="file"
              accept=".pdf,.jpg,.jpeg,.png,.webp"
              className={inputClass}
              onChange={(e) => setFile(e.target.files?.[0] || null)}
              required
            />
          </Field>
          <Button type="submit" loading={busy} disabled={!file}>
            <Upload className="h-4 w-4" />
            Submit for Review
          </Button>
        </form>
      </Panel>

      <Panel title="Verification History">
        {items.length === 0 ? (
          <EmptyState
            title="No verification requests yet"
            description="Upload a document above to submit your profile for administrator verification."
          />
        ) : (
          <div className="divide-y divide-[var(--border-default)]">
            {items.map((v) => (
              <div key={v.id} className="py-4 space-y-2 text-xs">
                <div className="flex items-center justify-between">
                  <Badge tone={statusTone(v.status)}>{v.status}</Badge>
                  <span className="text-[var(--ink-muted)]">
                    Submitted {formatDateTime(v.submitted_at)}
                  </span>
                </div>
                {v.decision_notes && (
                  <p className="text-[var(--ink-secondary)]">Notes: {v.decision_notes}</p>
                )}
                <ul className="list-disc pl-5 text-[var(--ink-muted)]">
                  {v.documents.map((d) => (
                    <li key={d.id}>
                      {d.document_type}: {d.original_filename} ({Math.round(d.size_bytes / 1024)} KB)
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        )}
      </Panel>
    </div>
  );
}
