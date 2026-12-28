"use client";

import Link from "next/link";
import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { CheckCircle2 } from "lucide-react";
import { PublicHeader } from "@/components/AppShell";
import { OAuthButtons } from "@/components/OAuthButtons";
import { BRAND } from "@/config/brand";
import { Button, ErrorBanner, Field, inputClass, Panel } from "@/design-system/components";
import { apiFetch, setAuthTokens } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { getSupabase, isSupabaseConfigured } from "@/lib/supabase";
import type { Category, ServiceItem } from "@/lib/types";

function RegisterForm() {
  const router = useRouter();
  const { refreshUser } = useAuth();
  const sp = useSearchParams();
  const initialRole = sp.get("role") === "professional" ? "professional" : "customer";

  const [role, setRole] = useState<"customer" | "professional">(initialRole);
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [city, setCity] = useState("");
  const [password, setPassword] = useState("");
  const [selectedCategoryId, setSelectedCategoryId] = useState("");
  const [selectedServiceIds, setSelectedServiceIds] = useState<string[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [services, setServices] = useState<ServiceItem[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  useEffect(() => {
    Promise.all([
      apiFetch<Category[]>("/services/categories", { skipAuth: true }),
      apiFetch<ServiceItem[]>("/services", { skipAuth: true }),
    ])
      .then(([cats, svcs]) => {
        setCategories(cats);
        setServices(svcs);
        if (cats.length > 0) setSelectedCategoryId(cats[0].id);
      })
      .catch(() => {});
  }, []);

  function toggleService(id: string) {
    setSelectedServiceIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : prev.length < 10 ? [...prev, id] : prev
    );
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (role === "professional" && selectedServiceIds.length === 0 && services.length > 0) {
      setError("Select at least one trade/service you offer.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      if (isSupabaseConfigured) {
        const sb = getSupabase();
        if (!sb) throw new Error("Supabase client unavailable.");
        const { data: sbData, error: sbErr } = await sb.auth.signUp({
          email,
          password,
          options: {
            emailRedirectTo: `${window.location.origin}/auth/callback`,
            data: {
              role,
              full_name: fullName,
              phone_e164: phone || null,
              city: city || "",
              service_ids: role === "professional" ? selectedServiceIds : [],
            },
          },
        });
        if (sbErr) throw new Error(sbErr.message);
        if (sbData.session?.access_token) {
          setAuthTokens(sbData.session.access_token, null);
          await refreshUser();
          router.replace(role === "professional" ? "/professional" : "/discover");
          return;
        }
      } else {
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
      }
      setDone(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Registration failed.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className={`mx-auto px-6 py-12 ${role === "professional" ? "max-w-2xl" : "max-w-md"}`}>
      <div className="mb-8 text-center">
        <h1 className="font-editorial text-3xl text-[var(--ink-primary)]">
          Create your {BRAND.name} account
        </h1>
        <p className="mt-2 text-xs text-[var(--ink-muted)]">
          {isSupabaseConfigured
            ? "Sign up with Google, or with email and password."
            : "Email verification is required before signing in."}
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
              We sent a verification link to <strong>{email}</strong>. Open the link (check spam
              too) to confirm your account before signing in.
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
                Customer (Hire Workers)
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
                Worker / Professional
              </button>
            </div>

            <OAuthButtons
              pendingOnboarding={{
                role,
                city,
                service_ids: role === "professional" ? selectedServiceIds : [],
              }}
              onError={setError}
              dividerLabel="or sign up with email"
            />

            <div className={`grid gap-4 ${role === "professional" ? "sm:grid-cols-2" : ""}`}>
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
              <Field label="Phone (optional)" hint="e.g. +919876543210">
                <input
                  className={inputClass}
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                />
              </Field>
              {role === "professional" && (
                <Field label="City / Area">
                  <input
                    className={inputClass}
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    placeholder="e.g. Pune, Bengaluru, Delhi"
                  />
                </Field>
              )}
            </div>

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

            {role === "professional" && categories.length > 0 && (
              <div className="space-y-3 rounded-[4px] border border-[var(--border-default)] bg-[var(--bg-canvas)] p-4">
                <div>
                  <span className="block text-xs font-semibold uppercase tracking-wider text-[var(--ink-primary)]">
                    1. Your Broad Trade Domain &amp; 2. Sub-Tasks ({selectedServiceIds.length}/10)
                  </span>
                  <p className="text-[11px] text-[var(--ink-muted)] mt-0.5">
                    Pick your main domain (e.g. Electrical, AC &amp; HVAC), then select what you
                    can repair. You can add custom repair keywords and ₹ rates after signing in.
                  </p>
                </div>

                {/* Broad domain tabs */}
                <div className="flex flex-wrap gap-1.5">
                  {categories.map((cat) => {
                    const countInCat = services.filter(
                      (s) => s.category_id === cat.id && selectedServiceIds.includes(s.id)
                    ).length;
                    const active = selectedCategoryId === cat.id;
                    return (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => setSelectedCategoryId(cat.id)}
                        className={`rounded-[3px] border px-2.5 py-1 text-[11px] cursor-pointer transition-colors ${
                          active
                            ? "border-[var(--accent)] bg-[var(--accent)] text-white font-medium"
                            : "border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--ink-secondary)] hover:bg-[var(--bg-subtle)]"
                        }`}
                      >
                        {cat.name}
                        {countInCat > 0 ? ` (${countInCat})` : ""}
                      </button>
                    );
                  })}
                </div>

                {/* Sub-tasks inside the chosen domain */}
                <div className="rounded-[4px] border border-[var(--border-default)] bg-[var(--bg-surface)] p-3">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--accent)] mb-2">
                    {categories.find((c) => c.id === selectedCategoryId)?.name || "Sub-tasks"} —
                    select what you repair:
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {services
                      .filter((s) => s.category_id === selectedCategoryId)
                      .map((svc) => {
                        const active = selectedServiceIds.includes(svc.id);
                        return (
                          <button
                            key={svc.id}
                            type="button"
                            onClick={() => toggleService(svc.id)}
                            className={`rounded-[3px] border px-2.5 py-1 text-[11px] cursor-pointer transition-colors ${
                              active
                                ? "border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)] font-medium"
                                : "border-[var(--border-strong)] bg-[var(--bg-canvas)] text-[var(--ink-secondary)]"
                            }`}
                          >
                            {svc.name}
                          </button>
                        );
                      })}
                  </div>
                </div>
              </div>
            )}

            <Button type="submit" loading={busy} className="w-full">
              Create {role === "professional" ? "worker" : "customer"} account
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
