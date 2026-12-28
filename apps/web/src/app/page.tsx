"use client";

import Image from "next/image";
import Link from "next/link";
import {
  ArrowRight,
  ArrowUpRight,
  CalendarCheck2,
  CheckCircle2,
  Compass,
  FileCheck2,
  MapPin,
  MessageSquareText,
  Navigation,
  Search,
  ShieldCheck,
  Star,
} from "lucide-react";
import { useEffect, useState } from "react";
import { PublicHeader } from "@/components/AppShell";
import { PublicFooter } from "@/components/PublicFooter";
import { BRAND } from "@/config/brand";
import { Button, EmptyState, Skeleton } from "@/design-system/components";
import { getCategoryMedia } from "@/lib/category-media";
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

  const featuredWithPhotos = categories.filter((c) => Boolean(getCategoryMedia(c.name, c.slug).image));
  const otherCategories = categories.filter((c) => !getCategoryMedia(c.name, c.slug).image);

  return (
    <div className="min-h-screen flex flex-col bg-[var(--bg-canvas)]">
      <PublicHeader />

      <main className="flex-1">
        {/* ─── A. Signature Art-Directed Two-Column Hero ───────────────────────── */}
        <section className="relative overflow-hidden border-b border-[var(--border-default)] bg-editorial-paper">
          <div className="mx-auto grid max-w-7xl items-center gap-12 px-5 sm:px-6 lg:grid-cols-12 lg:gap-10 lg:px-8 py-14 sm:py-18 lg:py-22">
            {/* Left Editorial Narrative */}
            <div className="lg:col-span-6 animate-fade-up">
              <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[var(--accent)]">
                Skilled Workforce Marketplace · India
              </p>

              <h1 className="mt-4 font-editorial text-[40px] sm:text-5xl lg:text-[58px] leading-[1.05] text-[var(--ink-primary)] font-normal">
                Trusted local craft,{" "}
                <span className="italic text-[var(--accent)]">matched with precision</span>.
              </h1>

              <p className="mt-5 max-w-lg text-[15.5px] leading-relaxed text-[var(--ink-secondary)]">
                {BRAND.name} connects households and businesses directly with independent
                electricians, plumbers, HVAC technicians, and skilled tradespeople — verified
                documents, transparent ₹ pricing, and live route tracking after booking.
              </p>

              <div className="mt-8 flex flex-wrap items-center gap-3">
                <Link href="/discover">
                  <Button size="lg">
                    Find a Professional
                    <ArrowRight className="h-4 w-4" />
                  </Button>
                </Link>
                <Link href="/register?role=professional">
                  <Button variant="secondary" size="lg">
                    Join as a Professional
                  </Button>
                </Link>
              </div>

              {/* Subtle data-backed trust line */}
              <div className="mt-9 flex flex-wrap items-center gap-x-6 gap-y-2 border-t border-[var(--border-default)] pt-5 text-xs text-[var(--ink-muted)]">
                {loaded && categories.length > 0 && (
                  <span className="inline-flex items-center gap-1.5 font-medium text-[var(--ink-secondary)]">
                    <span className="h-1.5 w-1.5 rounded-full bg-[var(--accent)]" />
                    {categories.length} live trade domains
                  </span>
                )}
                <span className="inline-flex items-center gap-1.5">
                  <ShieldCheck className="h-3.5 w-3.5 text-[var(--accent)]" />
                  Admin-reviewed credentials
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <MapPin className="h-3.5 w-3.5 text-[var(--earth)]" />
                  No fake listings or profiles
                </span>
              </div>
            </div>

            {/* Right Visual Composition — Real Editorial Photo + Live Quick Finder */}
            <div className="lg:col-span-6 animate-fade-up" style={{ animationDelay: "90ms" }}>
              <div className="relative">
                <div className="overflow-hidden rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-subtle)] shadow-[var(--shadow-md)] aspect-[4/3]">
                  <Image
                    src="/images/hero-craftsman.jpg"
                    alt="Skilled electrical technician inspecting a residential breaker panel"
                    width={1200}
                    height={900}
                    priority
                    className="h-full w-full object-cover object-center transition-transform duration-700 hover:scale-[1.02]"
                  />
                </div>

                {/* Live Marketplace Discovery Panel anchored cleanly beneath / overlapping corner */}
                <div className="mt-4 sm:mt-0 sm:relative sm:-mt-16 sm:mx-5 rounded-[8px] border border-[var(--border-default)] bg-[var(--bg-surface)] p-4 shadow-[var(--shadow-md)]">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[var(--teal)]">
                        Start a real search
                      </p>
                      <p className="text-sm font-semibold text-[var(--ink-primary)]">
                        Choose a trade &amp; radius on the map
                      </p>
                    </div>
                    <Link
                      href="/discover"
                      className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[6px] bg-[var(--accent)] text-white transition-transform hover:scale-105"
                      aria-label="Open discovery map"
                    >
                      <Search className="h-4 w-4" />
                    </Link>
                  </div>

                  {loaded && categories.length > 0 && (
                    <div className="mt-3 flex flex-wrap gap-1.5 border-t border-[var(--border-default)] pt-3">
                      {categories.slice(0, 5).map((cat) => (
                        <Link
                          key={cat.id}
                          href={`/services?category=${cat.id}`}
                          className="rounded-[4px] border border-[var(--border-default)] bg-[var(--bg-elevated)] px-2.5 py-1 text-[11px] font-medium text-[var(--ink-secondary)] transition-colors hover:border-[var(--accent)] hover:bg-[var(--accent-soft)] hover:text-[var(--accent)]"
                        >
                          {cat.name}
                        </Link>
                      ))}
                      {categories.length > 5 && (
                        <Link
                          href="/services"
                          className="rounded-[4px] px-2 py-1 text-[11px] font-semibold text-[var(--accent)] hover:underline"
                        >
                          +{categories.length - 5} more
                        </Link>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* ─── B. Service Categories Showcase (Real Backend Catalog + Editorial Photography) ─── */}
        <section className="mx-auto max-w-7xl px-5 sm:px-6 lg:px-8 py-16 lg:py-22">
          <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[var(--border-default)] pb-5">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--earth)]">
                Service Directory
              </p>
              <h2 className="mt-1 font-editorial text-3xl sm:text-4xl text-[var(--ink-primary)] font-normal">
                Explore trades by discipline
              </h2>
              <p className="mt-1.5 text-sm text-[var(--ink-muted)]">
                Every category below comes straight from our live service catalog.
              </p>
            </div>
            <Link
              href="/services"
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--accent)] hover:underline"
            >
              View full catalog
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>

          <div className="mt-10 space-y-6">
            {!loaded ? (
              <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
                {[1, 2, 3, 4].map((n) => (
                  <Skeleton key={n} className="h-72" />
                ))}
              </div>
            ) : categories.length === 0 ? (
              <EmptyState
                title="No service categories published yet"
                description="Crewline starts clean with zero fabricated listings. Administrators can publish categories and services from the Admin Console."
                action={
                  <Link href="/register">
                    <Button variant="secondary" size="sm">
                      Create an account
                    </Button>
                  </Link>
                }
              />
            ) : (
              <>
                {/* Featured photography cards */}
                {featuredWithPhotos.length > 0 && (
                  <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
                    {featuredWithPhotos.map((cat) => {
                      const media = getCategoryMedia(cat.name, cat.slug);
                      return (
                        <Link
                          key={cat.id}
                          href={`/services?category=${cat.id}`}
                          className="card-interactive group overflow-hidden rounded-[8px] border border-[var(--border-default)] bg-[var(--bg-surface)] flex flex-col"
                        >
                          <div className="relative aspect-[4/3] overflow-hidden bg-[var(--bg-subtle)]">
                            {media.image && (
                              <Image
                                src={media.image}
                                alt={media.alt}
                                width={800}
                                height={600}
                                className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                              />
                            )}
                          </div>
                          <div className="flex flex-1 flex-col justify-between p-5">
                            <div>
                              <h3 className="text-[15px] font-semibold text-[var(--ink-primary)] group-hover:text-[var(--accent)] transition-colors">
                                {cat.name}
                              </h3>
                              <p className="mt-1.5 text-xs leading-relaxed text-[var(--ink-muted)] line-clamp-2">
                                {cat.description || "Browse tasks and nearby professionals."}
                              </p>
                            </div>
                            <span className="mt-4 inline-flex items-center gap-1 text-xs font-semibold text-[var(--accent)]">
                              Explore tasks
                              <ArrowUpRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                            </span>
                          </div>
                        </Link>
                      );
                    })}
                  </div>
                )}

                {/* Secondary compact directory strip for remaining real categories */}
                {otherCategories.length > 0 && (
                  <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 pt-2">
                    {otherCategories.map((cat) => (
                      <Link
                        key={cat.id}
                        href={`/services?category=${cat.id}`}
                        className="card-interactive group flex items-center justify-between gap-4 rounded-[8px] border border-[var(--border-default)] bg-[var(--bg-surface)] px-5 py-4 hover:border-[var(--accent)]"
                      >
                        <div className="min-w-0">
                          <h3 className="truncate text-sm font-semibold text-[var(--ink-primary)] group-hover:text-[var(--accent)]">
                            {cat.name}
                          </h3>
                          <p className="mt-0.5 truncate text-xs text-[var(--ink-muted)]">
                            {cat.description || "Available skilled services"}
                          </p>
                        </div>
                        <ArrowUpRight className="h-4 w-4 shrink-0 text-[var(--ink-muted)] group-hover:text-[var(--accent)] transition-colors" />
                      </Link>
                    ))}
                  </div>
                )}
              </>
            )}
          </div>
        </section>

        {/* ─── C. How Crewline Works (3-Step Editorial Journey) ────────────────── */}
        <section className="border-y border-[var(--border-default)] bg-[var(--bg-surface)]">
          <div className="mx-auto max-w-7xl px-5 sm:px-6 lg:px-8 py-16 lg:py-22">
            <div className="max-w-2xl">
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--teal)]">
                How it works
              </p>
              <h2 className="mt-1 font-editorial text-3xl sm:text-4xl text-[var(--ink-primary)] font-normal">
                From service request to completion, clearly tracked.
              </h2>
            </div>

            <div className="mt-12 grid gap-8 md:grid-cols-3 relative">
              {[
                {
                  step: "01",
                  icon: <Compass className="h-5 w-5" />,
                  tone: "bg-[var(--accent-soft)] text-[var(--accent)] border-[var(--accent-border)]",
                  title: "Discover nearby talent",
                  body: "Pick a broad trade domain, select a specific task, or describe the problem in your own words. Crewline searches active workers inside your chosen radius.",
                },
                {
                  step: "02",
                  icon: <CalendarCheck2 className="h-5 w-5" />,
                  tone: "bg-[var(--earth-soft)] text-[var(--earth)] border-[var(--earth-border)]",
                  title: "Review & request a booking",
                  body: "Compare verification status, experience, quoted rates in ₹, and past reviews. Submit a structured booking request directly to the professional.",
                },
                {
                  step: "03",
                  icon: <Navigation className="h-5 w-5" />,
                  tone: "bg-[var(--teal-soft)] text-[var(--teal)] border-[var(--teal-border)]",
                  title: "Track route & finish confidently",
                  body: "Once accepted, both sides see distance and a highlighted road route on the map. Follow each status update through completion and leave a verified review.",
                },
              ].map((item) => (
                <div
                  key={item.step}
                  className="relative flex flex-col border-t-2 border-[var(--border-default)] pt-6"
                >
                  <div className="flex items-center justify-between">
                    <span
                      className={`inline-flex h-10 w-10 items-center justify-center rounded-[8px] border ${item.tone}`}
                    >
                      {item.icon}
                    </span>
                    <span className="font-mono text-2xl font-medium text-[var(--border-strong)]">
                      {item.step}
                    </span>
                  </div>
                  <h3 className="mt-5 text-base font-semibold text-[var(--ink-primary)]">
                    {item.title}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-[var(--ink-secondary)]">
                    {item.body}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* ─── D. Trust & Verification Standards (Plain Customer Language) ─────── */}
        <section className="mx-auto max-w-7xl px-5 sm:px-6 lg:px-8 py-16 lg:py-22">
          <div className="grid gap-12 lg:grid-cols-12 items-start">
            <div className="lg:col-span-4 space-y-4">
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--accent)]">
                Built for trust
              </p>
              <h2 className="font-editorial text-3xl sm:text-4xl leading-tight text-[var(--ink-primary)] font-normal">
                Real standards behind every booking.
              </h2>
              <p className="text-sm leading-relaxed text-[var(--ink-secondary)]">
                Hiring someone to work in your home or business demands more than a directory.
                Crewline enforces practical safeguards at every step.
              </p>
              <Link href="/discover" className="inline-block pt-2">
                <Button variant="secondary" size="sm">
                  Start searching
                  <ArrowRight className="h-3.5 w-3.5" />
                </Button>
              </Link>
            </div>

            <div className="lg:col-span-8 grid gap-4 sm:grid-cols-2">
              {[
                {
                  icon: <FileCheck2 className="h-4 w-4 text-[var(--accent)]" />,
                  title: "Document verification queue",
                  body: "Government IDs, licenses, and certifications are kept private and reviewed directly by platform administrators.",
                },
                {
                  icon: <MapPin className="h-4 w-4 text-[var(--earth)]" />,
                  title: "Location-aware availability",
                  body: "Only workers marked Active and covering your area appear in results. Exact locations are shared only after a booking is accepted.",
                },
                {
                  icon: <CheckCircle2 className="h-4 w-4 text-[var(--teal)]" />,
                  title: "Clear booking history",
                  body: "Every request records each status change from submission to completion so both customer and worker share one reliable timeline.",
                },
                {
                  icon: <Star className="h-4 w-4 text-[var(--earth)]" />,
                  title: "Reviews tied to real jobs",
                  body: "Customers can only leave ratings after a job is marked complete — keeping feedback grounded in real completed work.",
                },
                {
                  icon: <MessageSquareText className="h-4 w-4 text-[var(--accent)]" />,
                  title: "Formal dispute resolution",
                  body: "If an issue arises on an active or finished job, either party can raise a structured dispute for administrator review.",
                },
                {
                  icon: <ShieldCheck className="h-4 w-4 text-[var(--teal)]" />,
                  title: "Zero fabricated activity",
                  body: "When a category or area has no active workers yet, Crewline tells you honestly instead of filling screens with fake listings.",
                },
              ].map((feat) => (
                <div
                  key={feat.title}
                  className="rounded-[8px] border border-[var(--border-default)] bg-[var(--bg-surface)] p-5 shadow-[var(--shadow-xs)]"
                >
                  <div className="flex items-center gap-2.5">
                    {feat.icon}
                    <h3 className="text-sm font-semibold text-[var(--ink-primary)]">
                      {feat.title}
                    </h3>
                  </div>
                  <p className="mt-2 text-xs leading-relaxed text-[var(--ink-secondary)]">
                    {feat.body}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* ─── E. Dedicated Professional Onboarding Invitation ───────────────────── */}
        <section className="bg-forest-panel text-[#f6f2ea] border-t border-white/10">
          <div className="mx-auto grid max-w-7xl items-center gap-10 px-5 sm:px-6 lg:grid-cols-12 lg:px-8 py-16 lg:py-22">
            <div className="lg:col-span-6 space-y-5">
              <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#e0b886]">
                For Skilled Professionals
              </p>
              <h2 className="font-editorial text-3xl sm:text-4xl lg:text-[44px] leading-[1.08] font-normal">
                Run your trade with <span className="italic text-[#e8d5b5]">structure and control</span>.
              </h2>
              <p className="text-sm sm:text-base leading-relaxed text-[#cad6ce] max-w-lg">
                List your exact sub-tasks and rates in ₹, toggle yourself Active or Inactive
                anytime, submit verification credentials privately, and share live directions only
                once you accept a job.
              </p>
              <ul className="grid gap-2.5 sm:grid-cols-2 text-xs text-[#d6e1da] pt-1">
                {[
                  "Choose your own service domains",
                  "One-click Active / Inactive switch",
                  "Live GPS route after acceptance",
                  "Clear job history & customer reviews",
                ].map((pt) => (
                  <li key={pt} className="flex items-center gap-2">
                    <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[#7cc49b]" />
                    <span>{pt}</span>
                  </li>
                ))}
              </ul>
              <div className="pt-3 flex flex-wrap gap-3">
                <Link href="/register?role=professional">
                  <Button
                    size="lg"
                    className="bg-[#f6f2ea] text-[#173c2e] border-[#f6f2ea] hover:bg-white hover:text-[#112d22]"
                  >
                    Create Professional Account
                    <ArrowRight className="h-4 w-4" />
                  </Button>
                </Link>
                <Link href="/login">
                  <Button
                    variant="ghost"
                    size="lg"
                    className="text-[#e8e3d9] border-white/20 hover:bg-white/10 hover:text-white"
                  >
                    Sign in to console
                  </Button>
                </Link>
              </div>
            </div>

            <div className="lg:col-span-6">
              <div className="overflow-hidden rounded-[10px] border border-white/15 shadow-2xl aspect-[4/3]">
                <Image
                  src="/images/pro-workshop.jpg"
                  alt="Skilled craftsman organizing hand tools inside a dark green canvas roll"
                  width={1200}
                  height={900}
                  className="h-full w-full object-cover"
                />
              </div>
            </div>
          </div>
        </section>
      </main>

      <PublicFooter />
    </div>
  );
}
