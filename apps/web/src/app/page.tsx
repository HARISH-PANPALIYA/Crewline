"use client";

import Link from "next/link";
import {
  ArrowRight,
  ArrowUpRight,
  CheckCircle2,
  Compass,
  MapPin,
  ShieldCheck,
  SlidersHorizontal,
} from "lucide-react";
import { useEffect, useState } from "react";
import { PublicHeader } from "@/components/AppShell";
import { BRAND } from "@/config/brand";
import { Button, EmptyState } from "@/design-system/components";
import { apiFetch } from "@/lib/api";
import type { Category } from "@/lib/types";

const CATEGORY_ACCENTS = [
  { dot: "bg-[var(--accent)]", hover: "hover:border-[var(--accent)]", soft: "bg-[var(--accent-soft)] text-[var(--accent)]" },
  { dot: "bg-[var(--earth)]", hover: "hover:border-[var(--earth)]", soft: "bg-[var(--earth-soft)] text-[var(--earth)]" },
  { dot: "bg-[var(--teal)]", hover: "hover:border-[var(--teal)]", soft: "bg-[var(--teal-soft)] text-[var(--teal)]" },
];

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

      {/* Editorial Hero with Subtle Organic Warm Mesh */}
      <main className="flex-1">
        <section className="relative overflow-hidden border-b border-[var(--border-default)] bg-hero-mesh">
          <div className="mx-auto grid max-w-7xl items-center gap-12 px-6 py-18 lg:grid-cols-12 lg:py-24">
            <div className="lg:col-span-7 animate-fade-up">
              <span className="inline-flex items-center gap-2 rounded-full border border-[var(--accent-border)] bg-[var(--accent-soft)] px-3.5 py-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--accent)]">
                <span className="h-1.5 w-1.5 rounded-full bg-[#1f8a57]" />
                Workforce Service Marketplace · ₹ INR
              </span>

              <h1 className="mt-5 font-editorial text-4xl sm:text-5xl lg:text-[58px] leading-[1.06] text-[var(--ink-primary)]">
                Skilled professionals, matched by location, availability, and{" "}
                <span className="italic text-[var(--accent)]">verified craft</span>.
              </h1>

              <p className="mt-6 max-w-xl text-base leading-relaxed text-[var(--ink-secondary)]">
                {BRAND.name} connects households and businesses with independent blue-collar
                professionals through PostGIS radius matching, live route tracking after booking,
                and transparent document verification.
              </p>

              <div className="mt-8 flex flex-wrap items-center gap-3">
                <Link href="/discover">
                  <Button size="lg">
                    Find a worker near you
                    <ArrowRight className="h-4 w-4" />
                  </Button>
                </Link>
                <Link href="/register?role=professional">
                  <Button variant="secondary" size="lg">
                    Join as a worker
                  </Button>
                </Link>
              </div>
            </div>

            {/* Live Catalog Preview Card (Zero Fabricated Numbers) */}
            <div className="lg:col-span-5 animate-fade-up" style={{ animationDelay: "80ms" }}>
              <div className="rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-surface)]/95 p-5 shadow-[var(--shadow-md)] backdrop-blur-sm">
                <div className="flex items-center justify-between border-b border-[var(--border-default)] pb-3.5">
                  <div>
                    <p className="text-[10.5px] font-semibold uppercase tracking-[0.14em] text-[var(--teal)]">
                      Live Trade Domains
                    </p>
                    <p className="mt-0.5 text-sm font-semibold text-[var(--ink-primary)]">
                      Browse available categories
                    </p>
                  </div>
                  <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[var(--earth-soft)] text-[var(--earth)] border border-[var(--earth-border)]">
                    <MapPin className="h-4 w-4" />
                  </span>
                </div>

                <div className="mt-4">
                  {!loaded ? (
                    <div className="grid grid-cols-2 gap-2">
                      {[1, 2, 3, 4, 5, 6].map((n) => (
                        <div
                          key={n}
                          className="h-9 rounded-[6px] bg-[var(--bg-subtle)] animate-pulse"
                        />
                      ))}
                    </div>
                  ) : categories.length === 0 ? (
                    <p className="py-6 text-center text-xs text-[var(--ink-muted)]">
                      No domains published yet.
                    </p>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {categories.slice(0, 8).map((cat, idx) => {
                        const tone = CATEGORY_ACCENTS[idx % CATEGORY_ACCENTS.length];
                        return (
                          <Link
                            key={cat.id}
                            href="/discover"
                            className={`group flex items-center justify-between gap-2 rounded-[6px] border border-[var(--border-default)] bg-[var(--bg-elevated)] px-3 py-2 text-xs font-medium text-[var(--ink-primary)] transition-all duration-150 ${tone.hover} hover:bg-[var(--bg-surface)] hover:shadow-[var(--shadow-xs)]`}
                          >
                            <span className="flex items-center gap-2 min-w-0">
                              <span className={`h-2 w-2 rounded-full shrink-0 ${tone.dot}`} />
                              <span className="truncate">{cat.name}</span>
                            </span>
                            <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-[var(--ink-muted)] opacity-0 -translate-x-1 transition-all group-hover:opacity-100 group-hover:translate-x-0 group-hover:text-[var(--accent)]" />
                          </Link>
                        );
                      })}
                    </div>
                  )}
                </div>

                <div className="mt-4 flex items-center justify-between border-t border-[var(--border-default)] pt-3 text-[11px] text-[var(--ink-muted)]">
                  <span>Live GPS + radius matching</span>
                  <Link
                    href="/discover"
                    className="font-semibold text-[var(--accent)] hover:underline"
                  >
                    Open map search →
                  </Link>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Principles Strip — Color-Coded Medallions, Zero Fake Metrics */}
        <section className="border-b border-[var(--border-default)] bg-[var(--bg-surface)]">
          <div className="mx-auto grid max-w-7xl divide-y divide-[var(--border-default)] md:grid-cols-3 md:divide-x md:divide-y-0">
            {[
              {
                icon: <Compass className="h-5 w-5 stroke-[1.75]" />,
                wrap: "bg-[var(--accent-soft)] text-[var(--accent)] border-[var(--accent-border)]",
                title: "Geospatial Precision",
                body: "PostGIS geography indexes filter active workers by live GPS location and your chosen search radius, plus highlighted road routing once accepted.",
              },
              {
                icon: <ShieldCheck className="h-5 w-5 stroke-[1.75]" />,
                wrap: "bg-[var(--teal-soft)] text-[var(--teal)] border-[var(--teal-border)]",
                title: "Document Verification",
                body: "Trade licenses and government IDs are stored privately and reviewed directly by administrators in the verification queue.",
              },
              {
                icon: <SlidersHorizontal className="h-5 w-5 stroke-[1.75]" />,
                wrap: "bg-[var(--earth-soft)] text-[var(--earth)] border-[var(--earth-border)]",
                title: "Accountable Lifecycle",
                body: "Every booking follows a transaction-safe state machine with status history, verified reviews, disputes, and full CSV-exportable analytics.",
              },
            ].map((item) => (
              <div
                key={item.title}
                className="group p-8 lg:p-10 transition-colors hover:bg-[var(--bg-elevated)]/65"
              >
                <span
                  className={`inline-flex h-10 w-10 items-center justify-center rounded-[8px] border transition-transform duration-150 group-hover:scale-105 ${item.wrap}`}
                >
                  {item.icon}
                </span>
                <h2 className="mt-4 text-sm font-semibold text-[var(--ink-primary)]">
                  {item.title}
                </h2>
                <p className="mt-2 text-xs leading-relaxed text-[var(--ink-secondary)]">
                  {item.body}
                </p>
              </div>
            ))}
          </div>
        </section>

        {/* Live Service Directory */}
        <section className="mx-auto max-w-7xl px-6 py-16 lg:py-20">
          <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[var(--border-default)] pb-5">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--earth)]">
                Predefined Catalog
              </p>
              <h2 className="mt-1 font-editorial text-3xl text-[var(--ink-primary)]">
                Service Directory
              </h2>
              <p className="mt-1 text-sm text-[var(--ink-muted)]">
                Live trade domains managed by platform administrators.
              </p>
            </div>
            <Link
              href="/services"
              className="inline-flex items-center gap-1 rounded-full border border-[var(--accent-border)] bg-[var(--accent-soft)] px-3.5 py-1.5 text-xs font-semibold text-[var(--accent)] transition-colors hover:bg-[var(--accent)] hover:text-white"
            >
              Browse all services
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          <div className="mt-8">
            {!loaded ? (
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {[1, 2, 3].map((n) => (
                  <div
                    key={n}
                    className="h-28 rounded-[8px] border border-[var(--border-default)] bg-[var(--bg-subtle)] animate-pulse"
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
                {categories.map((cat, idx) => {
                  const tone = CATEGORY_ACCENTS[idx % CATEGORY_ACCENTS.length];
                  return (
                    <Link
                      key={cat.id}
                      href={`/services?category=${cat.id}`}
                      className={`card-interactive group flex flex-col justify-between rounded-[8px] border border-[var(--border-default)] bg-[var(--bg-surface)] p-6 ${tone.hover}`}
                    >
                      <div>
                        <div className="flex items-center justify-between">
                          <span
                            className={`rounded-full px-2 py-0.5 font-mono text-[10px] font-semibold ${tone.soft}`}
                          >
                            {String(idx + 1).padStart(2, "0")}
                          </span>
                          <ArrowUpRight className="h-4 w-4 text-[var(--ink-muted)] transition-all duration-150 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-[var(--accent)]" />
                        </div>
                        <h3 className="mt-3 text-base font-semibold text-[var(--ink-primary)] group-hover:text-[var(--accent)] transition-colors">
                          {cat.name}
                        </h3>
                        <p className="mt-2 text-xs leading-relaxed text-[var(--ink-muted)] line-clamp-2">
                          {cat.description ||
                            "Browse available tasks and verified nearby professionals."}
                        </p>
                      </div>
                    </Link>
                  );
                })}
              </div>
            )}
          </div>
        </section>

        {/* Three Distinct Role-Colored Workspaces */}
        <section className="border-t border-[var(--border-default)] bg-[var(--bg-subtle)]/55">
          <div className="mx-auto max-w-7xl px-6 py-16">
            <div className="max-w-xl">
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--teal)]">
                Built for every role
              </p>
              <h2 className="mt-1 font-editorial text-3xl text-[var(--ink-primary)]">
                Three distinct workspaces
              </h2>
            </div>
            <div className="mt-8 grid gap-6 md:grid-cols-3">
              {[
                {
                  title: "Customer",
                  bar: "bg-[var(--earth)]",
                  check: "text-[var(--earth)]",
                  badge: "bg-[var(--earth-soft)] text-[var(--earth)]",
                  points: [
                    "Pick a broad domain, sub-task, or write your custom query",
                    "View transparent match scores, ₹ rates, and ACTIVE status",
                    "Track your worker live on the highlighted road map",
                  ],
                  cta: "Register as Customer",
                  href: "/register?role=customer",
                },
                {
                  title: "Worker / Professional",
                  bar: "bg-[var(--accent)]",
                  check: "text-[var(--accent)]",
                  badge: "bg-[var(--accent-soft)] text-[var(--accent)]",
                  points: [
                    "Flip Active / Inactive anytime to control job requests",
                    "List sub-tasks, custom repair keywords, and ₹ pricing",
                    "Share live GPS route after accepting a job & upload ID docs",
                  ],
                  cta: "Register as Worker",
                  href: "/register?role=professional",
                },
                {
                  title: "Administration",
                  bar: "bg-[var(--teal)]",
                  check: "text-[var(--teal)]",
                  badge: "bg-[var(--teal-soft)] text-[var(--teal)]",
                  points: [
                    "Review worker documents in a private approval queue",
                    "Track worker counts per category, income & cancellation rates",
                    "Resolve disputes, moderate reviews & export CSV reports",
                  ],
                  cta: "Sign in to Console",
                  href: "/login",
                },
              ].map((col) => (
                <div
                  key={col.title}
                  className="card-interactive flex flex-col overflow-hidden rounded-[8px] border border-[var(--border-default)] bg-[var(--bg-surface)]"
                >
                  <div className={`h-1 w-full ${col.bar}`} />
                  <div className="flex flex-1 flex-col p-6">
                    <span
                      className={`w-fit rounded-full px-2.5 py-0.5 text-[10.5px] font-semibold uppercase tracking-wider ${col.badge}`}
                    >
                      {col.title}
                    </span>
                    <ul className="mt-4 flex-1 space-y-2.5 text-xs text-[var(--ink-secondary)]">
                      {col.points.map((pt) => (
                        <li key={pt} className="flex items-start gap-2">
                          <CheckCircle2 className={`h-3.5 w-3.5 mt-0.5 shrink-0 ${col.check}`} />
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
                </div>
              ))}
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-[var(--border-default)] bg-[var(--bg-canvas)]">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-6 py-8 text-xs text-[var(--ink-muted)]">
          <span>
            © {new Date().getFullYear()} {BRAND.name}. Transparent architecture, live database
            persistence, zero fabricated listings.
          </span>
          <div className="flex gap-5">
            <Link href="/services" className="hover:text-[var(--accent)] transition-colors">
              Services
            </Link>
            <Link href="/discover" className="hover:text-[var(--accent)] transition-colors">
              Discover
            </Link>
            <Link href="/login" className="hover:text-[var(--accent)] transition-colors">
              Sign in
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
