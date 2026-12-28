"use client";

import Link from "next/link";
import { ArrowRight, CheckCircle2, Compass, ShieldCheck, SlidersHorizontal } from "lucide-react";
import { useEffect, useState } from "react";
import { PublicHeader } from "@/components/AppShell";
import { BRAND } from "@/config/brand";
import { Button, EmptyState } from "@/design-system/components";
import { apiFetch } from "@/lib/api";
import type { Category } from "@/lib/types";

export default function LandingPage() {
  const [categories, setCategories] = useState<Category[]>([]);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    apiFetch<Category[]>("/services/categories", { skipAuth: true })
      .then((data) => setCategories(data))
      .catch(() => setCategories([]))
      .finally(() => setLoaded(true));
  }, []);

  return (
    <div className="min-h-screen flex flex-col bg-[var(--bg-canvas)]">
      <PublicHeader />

      {/* Editorial Hero */}
      <main className="flex-1">
        <section className="border-b border-[var(--border-default)]">
          <div className="mx-auto max-w-7xl px-6 py-20 lg:py-28">
            <div className="max-w-3xl">
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[var(--accent)]">
                Workforce Service Marketplace
              </p>
              <h1 className="mt-4 font-editorial text-4xl sm:text-5xl lg:text-[58px] leading-[1.08] text-[var(--ink-primary)]">
                Skilled professionals, matched by location, availability, and verified craft.
              </h1>
              <p className="mt-6 max-w-xl text-base leading-relaxed text-[var(--ink-secondary)]">
                {BRAND.name} connects customers with verified independent professionals through
                transparent geospatial matching, structured booking workflows, and auditable
                platform governance.
              </p>
              <div className="mt-8 flex flex-wrap items-center gap-3">
                <Link href="/discover">
                  <Button size="lg">
                    Find a professional
                    <ArrowRight className="h-4 w-4" />
                  </Button>
                </Link>
                <Link href="/register?role=professional">
                  <Button variant="secondary" size="lg">
                    Join as a professional
                  </Button>
                </Link>
              </div>
            </div>
          </div>
        </section>

        {/* Principles Strip — No Fake Metrics */}
        <section className="border-b border-[var(--border-default)] bg-[var(--bg-surface)]">
          <div className="mx-auto grid max-w-7xl divide-y divide-[var(--border-default)] md:grid-cols-3 md:divide-x md:divide-y-0">
            <div className="p-8 lg:p-10">
              <Compass className="h-5 w-5 text-[var(--accent)] stroke-[1.75]" />
              <h2 className="mt-4 text-sm font-semibold text-[var(--ink-primary)]">
                Geospatial Precision
              </h2>
              <p className="mt-2 text-xs leading-relaxed text-[var(--ink-secondary)]">
                Service areas and proximity filtering are powered by PostGIS geography indexes —
                returning professionals who genuinely cover your address.
              </p>
            </div>
            <div className="p-8 lg:p-10">
              <ShieldCheck className="h-5 w-5 text-[var(--accent)] stroke-[1.75]" />
              <h2 className="mt-4 text-sm font-semibold text-[var(--ink-primary)]">
                Document Verification
              </h2>
              <p className="mt-2 text-xs leading-relaxed text-[var(--ink-secondary)]">
                Verification documents are validated, stored privately, and reviewed by platform
                administrators before regulated services appear in search.
              </p>
            </div>
            <div className="p-8 lg:p-10">
              <SlidersHorizontal className="h-5 w-5 text-[var(--accent)] stroke-[1.75]" />
              <h2 className="mt-4 text-sm font-semibold text-[var(--ink-primary)]">
                Accountable Lifecycle
              </h2>
              <p className="mt-2 text-xs leading-relaxed text-[var(--ink-secondary)]">
                Every booking follows a transaction-safe state machine with status history,
                idempotency protection, verified reviews, and formal dispute resolution.
              </p>
            </div>
          </div>
        </section>

        {/* Live Service Categories (Honest Empty State if none configured yet) */}
        <section className="mx-auto max-w-7xl px-6 py-16 lg:py-20">
          <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[var(--border-default)] pb-5">
            <div>
              <h2 className="font-editorial text-3xl text-[var(--ink-primary)]">
                Service Directory
              </h2>
              <p className="mt-1 text-sm text-[var(--ink-muted)]">
                Live categories published by platform administrators.
              </p>
            </div>
            <Link href="/services" className="text-sm font-medium text-[var(--accent)] hover:underline">
              Browse all services →
            </Link>
          </div>

          <div className="mt-8">
            {!loaded ? (
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {[1, 2, 3].map((n) => (
                  <div
                    key={n}
                    className="h-28 rounded-[4px] border border-[var(--border-default)] bg-[var(--bg-subtle)] animate-pulse"
                  />
                ))}
              </div>
            ) : categories.length === 0 ? (
              <EmptyState
                title="No service categories published yet"
                description="This marketplace starts clean with zero fabricated listings. Administrators can publish service categories and services from the Admin Console."
                action={
                  <Link href="/register">
                    <Button variant="secondary" size="sm">
                      Create an account
                    </Button>
                  </Link>
                }
              />
            ) : (
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {categories.map((cat) => (
                  <Link
                    key={cat.id}
                    href={`/services?category=${cat.id}`}
                    className="group rounded-[4px] border border-[var(--border-default)] bg-[var(--bg-surface)] p-6 transition-colors hover:border-[var(--accent)]"
                  >
                    <h3 className="text-base font-semibold text-[var(--ink-primary)] group-hover:text-[var(--accent)]">
                      {cat.name}
                    </h3>
                    <p className="mt-2 text-xs leading-relaxed text-[var(--ink-muted)] line-clamp-2">
                      {cat.description || "Browse available services and verified professionals."}
                    </p>
                  </Link>
                ))}
              </div>
            )}
          </div>
        </section>

        {/* How It Works */}
        <section className="border-t border-[var(--border-default)] bg-[var(--bg-subtle)]/60">
          <div className="mx-auto max-w-7xl px-6 py-16">
            <h2 className="font-editorial text-3xl text-[var(--ink-primary)]">
              Three distinct workspaces
            </h2>
            <div className="mt-8 grid gap-6 md:grid-cols-3">
              {[
                {
                  title: "Customer",
                  points: [
                    "Search by service, skills, radius, and availability",
                    "Inspect transparent match scores and ratings",
                    "Request, track, complete, and review bookings",
                  ],
                  cta: "Register as Customer",
                  href: "/register?role=customer",
                },
                {
                  title: "Professional",
                  points: [
                    "Publish services, pricing models, and skill profiles",
                    "Define geographic coverage and weekly schedules",
                    "Accept requests, upload verification docs, reply to reviews",
                  ],
                  cta: "Register as Professional",
                  href: "/register?role=professional",
                },
                {
                  title: "Administration",
                  points: [
                    "Review verification documents in a private queue",
                    "Manage users, service catalog, and ranking weights",
                    "Resolve disputes, moderate reviews, inspect audit logs",
                  ],
                  cta: "Sign in to Console",
                  href: "/login",
                },
              ].map((col) => (
                <div
                  key={col.title}
                  className="flex flex-col rounded-[4px] border border-[var(--border-default)] bg-[var(--bg-surface)] p-6"
                >
                  <h3 className="text-sm font-semibold uppercase tracking-wider text-[var(--ink-primary)]">
                    {col.title}
                  </h3>
                  <ul className="mt-4 flex-1 space-y-2.5 text-xs text-[var(--ink-secondary)]">
                    {col.points.map((pt) => (
                      <li key={pt} className="flex items-start gap-2">
                        <CheckCircle2 className="h-3.5 w-3.5 mt-0.5 shrink-0 text-[var(--accent)]" />
                        <span>{pt}</span>
                      </li>
                    ))}
                  </ul>
                  <Link href={col.href} className="mt-6">
                    <Button variant="secondary" size="sm" className="w-full">
                      {col.cta}
                    </Button>
                  </Link>
                </div>
              ))}
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-[var(--border-default)] bg-[var(--bg-canvas)]">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-6 py-8 text-xs text-[var(--ink-muted)]">
          <span>
            © {new Date().getFullYear()} {BRAND.name}. Built with transparent architecture and real
            database persistence.
          </span>
          <div className="flex gap-5">
            <Link href="/services" className="hover:text-[var(--ink-primary)]">
              Services
            </Link>
            <Link href="/discover" className="hover:text-[var(--ink-primary)]">
              Discover
            </Link>
            <Link href="/login" className="hover:text-[var(--ink-primary)]">
              Sign in
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
