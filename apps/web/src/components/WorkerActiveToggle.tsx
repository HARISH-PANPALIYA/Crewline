"use client";

import { useState } from "react";
import { Loader2 } from "lucide-react";
import { apiFetch } from "@/lib/api";
import type { ProProfile } from "@/lib/types";

export function WorkerActiveToggle({
  isActive,
  onChanged,
  onError,
}: {
  isActive: boolean;
  onChanged: (updated: ProProfile) => void;
  onError?: (msg: string) => void;
}) {
  const [busy, setBusy] = useState(false);

  async function toggle() {
    setBusy(true);
    try {
      const updated = await apiFetch<ProProfile>("/professionals/me/status", {
        method: "PATCH",
        body: JSON.stringify({ is_accepting_bookings: !isActive }),
      });
      onChanged(updated);
    } catch (err) {
      onError?.(err instanceof Error ? err.message : "Could not update active status.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <button
      type="button"
      role="switch"
      aria-checked={isActive}
      disabled={busy}
      onClick={toggle}
      className={`inline-flex items-center gap-2.5 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer disabled:opacity-60 ${
        isActive
          ? "border-[#2f6b47] bg-[#edf5ef] text-[#215235]"
          : "border-[var(--border-strong)] bg-[var(--bg-subtle)] text-[var(--ink-secondary)]"
      }`}
    >
      {busy ? (
        <Loader2 className="h-3.5 w-3.5 animate-spin" />
      ) : (
        <span
          className={`relative inline-flex h-4 w-7 items-center rounded-full transition-colors ${
            isActive ? "bg-[#2f6b47]" : "bg-[#b0aaa0]"
          }`}
        >
          <span
            className={`inline-block h-3 w-3 rounded-full bg-white shadow transition-transform ${
              isActive ? "translate-x-3.5" : "translate-x-0.5"
            }`}
          />
        </span>
      )}
      <span>{isActive ? "Active — Receiving Jobs" : "Inactive — Hidden"}</span>
    </button>
  );
}
