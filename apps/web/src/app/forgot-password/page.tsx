"use client";

import Link from "next/link";
import { useState } from "react";
import { AuthSplitShell } from "@/components/AuthSplitShell";
import { Button, ErrorBanner, Field, inputClass, Panel } from "@/design-system/components";
import { apiFetch } from "@/lib/api";
import { getSupabase, isSupabaseConfigured } from "@/lib/supabase";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      if (isSupabaseConfigured) {
        const sb = getSupabase();
        const { error: sbErr } =
          (await sb?.auth.resetPasswordForEmail(email, {
            redirectTo: `${window.location.origin}/auth/callback?type=recovery`,
          })) || {};
        if (sbErr) throw new Error(sbErr.message);
        setMessage("If an account exists for that email, a password reset link has been sent.");
      } else {
        const res = await apiFetch<{ message: string }>("/auth/forgot-password", {
          method: "POST",
          skipAuth: true,
          body: JSON.stringify({ email }),
        });
        setMessage(res.message);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Request failed.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthSplitShell
      eyebrow="Account Recovery"
      title="Reset password"
      subtitle="Enter your registered email address and we will send a recovery link if an account exists."
    >
      <Panel>
        {message ? (
          <div className="space-y-4 text-xs text-[var(--ink-secondary)]">
            <p>{message}</p>
            <Link href="/login">
              <Button variant="secondary" className="w-full">
                Back to Sign in
              </Button>
            </Link>
          </div>
        ) : (
          <form onSubmit={onSubmit} className="space-y-4">
            {error && <ErrorBanner message={error} />}
            <Field label="Account email">
              <input
                type="email"
                required
                className={inputClass}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </Field>
            <Button type="submit" loading={busy} className="w-full">
              Send reset link
            </Button>
            <p className="text-center text-xs text-[var(--ink-muted)] pt-1">
              <Link href="/login" className="text-[var(--accent)] hover:underline">
                Return to Sign in
              </Link>
            </p>
          </form>
        )}
      </Panel>
    </AuthSplitShell>
  );
}
