"use client";

import { useState } from "react";
import { Loader2 } from "lucide-react";
import { getSupabase, isSupabaseConfigured } from "@/lib/supabase";

export const PENDING_ONBOARDING_KEY = "crewline_pending_onboarding";

export interface PendingOnboarding {
  role: "customer" | "professional";
  city?: string;
  service_ids?: string[];
}

export function OAuthButtons({
  pendingOnboarding,
  onError,
  dividerLabel = "or continue with email",
}: {
  pendingOnboarding?: PendingOnboarding;
  onError: (msg: string) => void;
  dividerLabel?: string;
}) {
  const [busy, setBusy] = useState(false);

  if (!isSupabaseConfigured) return null;

  async function startGoogleOAuth() {
    const sb = getSupabase();
    if (!sb) {
      onError("Supabase authentication is not configured.");
      return;
    }
    setBusy(true);
    try {
      if (pendingOnboarding) {
        sessionStorage.setItem(PENDING_ONBOARDING_KEY, JSON.stringify(pendingOnboarding));
      } else {
        sessionStorage.removeItem(PENDING_ONBOARDING_KEY);
      }
      const { error } = await sb.auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo: `${window.location.origin}/auth/callback`,
        },
      });
      if (error) {
        setBusy(false);
        onError(error.message);
      }
    } catch (err) {
      setBusy(false);
      onError(err instanceof Error ? err.message : "Could not start Google sign-in.");
    }
  }

  return (
    <div className="space-y-4">
      <button
        type="button"
        disabled={busy}
        onClick={startGoogleOAuth}
        className="w-full flex items-center justify-center gap-2.5 rounded-[4px] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-4 py-2.5 text-sm font-medium text-[var(--ink-primary)] transition-colors hover:bg-[var(--bg-subtle)] disabled:opacity-50 cursor-pointer"
      >
        {busy ? (
          <Loader2 className="h-4 w-4 animate-spin" />
        ) : (
          <svg className="h-4 w-4" viewBox="0 0 24 24" aria-hidden="true">
            <path
              fill="#4285F4"
              d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
            />
            <path
              fill="#34A853"
              d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z"
            />
            <path
              fill="#FBBC05"
              d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z"
            />
            <path
              fill="#EA4335"
              d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"
            />
          </svg>
        )}
        Continue with Google
      </button>

      <div className="relative flex items-center py-1">
        <div className="flex-grow border-t border-[var(--border-default)]" />
        <span className="mx-3 shrink-0 text-[11px] uppercase tracking-wider text-[var(--ink-muted)]">
          {dividerLabel}
        </span>
        <div className="flex-grow border-t border-[var(--border-default)]" />
      </div>
    </div>
  );
}
