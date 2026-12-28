"use client";

import Link from "next/link";
import { Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";
import { AuthSplitShell } from "@/components/AuthSplitShell";
import { Button, ErrorBanner, Field, inputClass, Panel } from "@/design-system/components";
import { apiFetch } from "@/lib/api";
import { getSupabase, isSupabaseConfigured } from "@/lib/supabase";

function ResetForm() {
  const sp = useSearchParams();
  const token = sp.get("token") || "";
  const [password, setPassword] = useState("");
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      if (isSupabaseConfigured) {
        const sb = getSupabase();
        const { error: sbErr } = (await sb?.auth.updateUser({ password })) || {};
        if (sbErr) throw new Error(sbErr.message);
      } else {
        await apiFetch("/auth/reset-password", {
          method: "POST",
          skipAuth: true,
          body: JSON.stringify({ token, new_password: password }),
        });
      }
      setDone(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Reset failed.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthSplitShell
      eyebrow="Account Security"
      title="Choose new password"
      subtitle="Use at least 10 characters with uppercase, lowercase, and a number."
    >
      <Panel>
        {done ? (
          <div className="space-y-4 text-center text-xs text-[var(--ink-secondary)]">
            <p>Your password has been updated.</p>
            <Link href="/login">
              <Button className="w-full">Sign in</Button>
            </Link>
          </div>
        ) : (
          <form onSubmit={onSubmit} className="space-y-4">
            {error && <ErrorBanner message={error} />}
            <Field label="New password" hint="Min 10 characters, upper/lower/digit.">
              <input
                type="password"
                required
                minLength={10}
                className={inputClass}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </Field>
            <Button
              type="submit"
              loading={busy}
              disabled={!isSupabaseConfigured && !token}
              className="w-full"
            >
              Update password
            </Button>
          </form>
        )}
      </Panel>
    </AuthSplitShell>
  );
}

export default function ResetPasswordPage() {
  return (
    <Suspense fallback={null}>
      <ResetForm />
    </Suspense>
  );
}
