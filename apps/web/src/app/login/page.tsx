"use client";

import Link from "next/link";
import { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { PublicHeader } from "@/components/AppShell";
import { OAuthButtons } from "@/components/OAuthButtons";
import { BRAND } from "@/config/brand";
import { Button, ErrorBanner, Field, inputClass, Panel } from "@/design-system/components";
import { ApiError, apiFetch } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { getSupabase, isSupabaseConfigured } from "@/lib/supabase";

function LoginForm() {
  const { login } = useAuth();
  const router = useRouter();
  const sp = useSearchParams();
  const next = sp.get("next");

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [showResend, setShowResend] = useState(false);
  const [resendMsg, setResendMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setShowResend(false);
    setResendMsg(null);
    try {
      const user = await login(email, password);
      if (next && next.startsWith("/")) {
        router.push(next);
      } else if (user.roles.includes("admin")) {
        router.push("/admin");
      } else if (user.roles.includes("professional")) {
        router.push("/professional");
      } else {
        router.push("/customer");
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Sign in failed.";
      if (
        (err instanceof ApiError && err.code === "email_not_verified") ||
        msg.toLowerCase().includes("email not confirmed")
      ) {
        setShowResend(true);
      }
      setError(msg);
    } finally {
      setBusy(false);
    }
  }

  async function resendVerification() {
    if (!email) return;
    try {
      if (isSupabaseConfigured) {
        const sb = getSupabase();
        const { error: sbErr } =
          (await sb?.auth.resend({
            type: "signup",
            email,
            options: { emailRedirectTo: `${window.location.origin}/auth/callback` },
          })) || {};
        if (sbErr) throw new Error(sbErr.message);
        setResendMsg("Verification email sent. Check your inbox and spam folder.");
      } else {
        const res = await apiFetch<{ message: string }>("/auth/resend-verification", {
          method: "POST",
          skipAuth: true,
          body: JSON.stringify({ email }),
        });
        setResendMsg(res.message);
      }
      setShowResend(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not resend verification email.");
    }
  }

  return (
    <main className="mx-auto max-w-md px-6 py-16">
      <div className="mb-8 text-center">
        <h1 className="font-editorial text-3xl text-[var(--ink-primary)]">
          Sign in to {BRAND.name}
        </h1>
        <p className="mt-2 text-xs text-[var(--ink-muted)]">
          Access your customer, professional, or administrator workspace.
        </p>
      </div>
      <Panel>
        <div className="mb-4">
          <OAuthButtons onError={setError} />
        </div>
        <form onSubmit={onSubmit} className="space-y-4">
          {error && <ErrorBanner message={error} />}
          {showResend && (
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={resendVerification}
              className="w-full"
            >
              Resend verification email
            </Button>
          )}
          {resendMsg && (
            <div className="rounded-[4px] border border-[#bdd9c7] bg-[var(--success-soft)] px-3 py-2 text-xs text-[var(--success)]">
              {resendMsg}
            </div>
          )}
          <Field label="Email address">
            <input
              type="email"
              required
              autoComplete="email"
              className={inputClass}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </Field>
          <Field label="Password">
            <input
              type="password"
              required
              autoComplete="current-password"
              className={inputClass}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </Field>
          <div className="flex justify-end">
            <Link
              href="/forgot-password"
              className="text-xs text-[var(--accent)] hover:underline"
            >
              Forgot password?
            </Link>
          </div>
          <Button type="submit" loading={busy} className="w-full">
            Sign in
          </Button>
        </form>
        <p className="mt-5 text-center text-xs text-[var(--ink-muted)]">
          New to {BRAND.name}?{" "}
          <Link href="/register" className="text-[var(--accent)] underline">
            Create an account
          </Link>
        </p>
      </Panel>
    </main>
  );
}

export default function LoginPage() {
  return (
    <div className="min-h-screen bg-[var(--bg-canvas)]">
      <PublicHeader />
      <Suspense fallback={null}>
        <LoginForm />
      </Suspense>
    </div>
  );
}
