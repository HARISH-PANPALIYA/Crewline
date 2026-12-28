"use client";

import Link from "next/link";
import { useState } from "react";
import { PublicHeader } from "@/components/AppShell";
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
    <div className="min-h-screen bg-[var(--bg-canvas)]">
      <PublicHeader />
      <main className="mx-auto max-w-md px-6 py-16">
        <h1 className="mb-6 text-center font-editorial text-3xl">Reset password</h1>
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
            </form>
          )}
        </Panel>
      </main>
    </div>
  );
}
