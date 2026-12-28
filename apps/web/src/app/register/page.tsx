"use client";

import Link from "next/link";
import { Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";
import { CheckCircle2 } from "lucide-react";
import { PublicHeader } from "@/components/AppShell";
import { BRAND } from "@/config/brand";
import { Button, ErrorBanner, Field, inputClass, Panel } from "@/design-system/components";
import { apiFetch } from "@/lib/api";

function RegisterForm() {
  const sp = useSearchParams();
  const initialRole = sp.get("role") === "professional" ? "professional" : "customer";

  const [role, setRole] = useState<"customer" | "professional">(initialRole);
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await apiFetch("/auth/register", {
        method: "POST",
        skipAuth: true,
        body: JSON.stringify({
          role,
          full_name: fullName,
          email,
          phone_e164: phone || null,
          password,
        }),
      });
      setDone(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Registration failed.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="mx-auto max-w-md px-6 py-14">
      <div className="mb-8 text-center">
        <h1 className="font-editorial text-3xl text-[var(--ink-primary)]">
          Create your {BRAND.name} account
        </h1>
        <p className="mt-2 text-xs text-[var(--ink-muted)]">
          Email verification is required before signing in.
        </p>
      </div>

      <Panel>
        {done ? (
          <div className="text-center space-y-4 py-4">
            <CheckCircle2 className="h-9 w-9 text-[var(--accent)] mx-auto" />
            <h2 className="text-base font-semibold text-[var(--ink-primary)]">
              Check your inbox
            </h2>
            <p className="text-xs text-[var(--ink-secondary)] leading-relaxed">
              We sent a verification link to <strong>{email}</strong>. Open the link to activate
              your account before signing in.
            </p>
            <p className="text-[11px] text-[var(--ink-muted)]">
              Local development email UI: <code className="font-mono">http://localhost:8025</code>
            </p>
            <Link href="/login">
              <Button className="w-full mt-2">Go to Sign in</Button>
            </Link>
          </div>
        ) : (
          <form onSubmit={onSubmit} className="space-y-4">
            {error && <ErrorBanner message={error} />}

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setRole("customer")}
                className={`rounded-[4px] border px-3 py-2 text-xs font-medium cursor-pointer ${
                  role === "customer"
                    ? "border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]"
                    : "border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--ink-secondary)]"
                }`}
              >
                Customer
              </button>
              <button
                type="button"
                onClick={() => setRole("professional")}
                className={`rounded-[4px] border px-3 py-2 text-xs font-medium cursor-pointer ${
                  role === "professional"
                    ? "border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]"
                    : "border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--ink-secondary)]"
                }`}
              >
                Professional
              </button>
            </div>

            <Field label="Full name">
              <input
                required
                minLength={2}
                className={inputClass}
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
              />
            </Field>
            <Field label="Email address">
              <input
                type="email"
                required
                className={inputClass}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </Field>
            <Field label="Phone (optional)" hint="E.164 format, e.g. +14155550100">
              <input
                className={inputClass}
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
              />
            </Field>
            <Field
              label="Password"
              hint="Min 10 characters with uppercase, lowercase, and a number."
            >
              <input
                type="password"
                required
                minLength={10}
                className={inputClass}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </Field>
            <Button type="submit" loading={busy} className="w-full">
              Create {role} account
            </Button>
          </form>
        )}
        <p className="mt-5 text-center text-xs text-[var(--ink-muted)]">
          Already have an account?{" "}
          <Link href="/login" className="text-[var(--accent)] underline">
            Sign in
          </Link>
        </p>
      </Panel>
    </main>
  );
}

export default function RegisterPage() {
  return (
    <div className="min-h-screen bg-[var(--bg-canvas)]">
      <PublicHeader />
      <Suspense fallback={null}>
        <RegisterForm />
      </Suspense>
    </div>
  );
}
