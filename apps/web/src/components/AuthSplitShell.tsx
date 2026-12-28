"use client";

import Link from "next/link";
import { CheckCircle2 } from "lucide-react";
import { BRAND } from "@/config/brand";
import { BrandMark } from "@/components/PublicFooter";

export function AuthSplitShell({
  eyebrow,
  title,
  subtitle,
  children,
  wide = false,
}: {
  eyebrow: string;
  title: string;
  subtitle: string;
  children: React.ReactNode;
  wide?: boolean;
}) {
  return (
    <div className="min-h-screen grid lg:grid-cols-12 bg-[var(--bg-canvas)]">
      {/* Left Architectural Brand Column */}
      <aside className="hidden lg:flex lg:col-span-5 flex-col justify-between bg-forest-panel text-[#f6f2ea] p-10 xl:p-14 relative overflow-hidden">
        <div
          className="pointer-events-none absolute inset-0 opacity-20 bg-cover bg-center mix-blend-luminosity"
          style={{ backgroundImage: "url('/images/pro-workshop.jpg')" }}
          aria-hidden="true"
        />
        <div className="relative z-10 flex items-center justify-between">
          <Link href="/" className="inline-flex items-center gap-2.5">
            <BrandMark inverse />
            <span className="font-editorial text-2xl font-normal">{BRAND.name}</span>
          </Link>
        </div>

        <div className="relative z-10 space-y-6 max-w-md">
          <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#e0b886]">
            {eyebrow}
          </p>
          <h2 className="font-editorial text-4xl leading-[1.1] font-normal">
            Dependable craft, backed by <span className="italic text-[#e8d5b5]">clear workflows</span>.
          </h2>
          <ul className="space-y-3 text-sm text-[#d4dfd8]">
            {[
              "Verified trade credentials reviewed by administrators",
              "Real location-based matching and live road route tracking",
              "Structured bookings, status history, and accountable reviews",
            ].map((item) => (
              <li key={item} className="flex items-start gap-2.5">
                <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5 text-[#7cc49b]" />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>

        <div className="relative z-10 text-xs text-[#9cb0a4]">
          © {new Date().getFullYear()} {BRAND.name} · Transparent marketplace pricing in ₹ INR
        </div>
      </aside>

      {/* Right Focused Form Column */}
      <main className="lg:col-span-7 flex flex-col bg-editorial-paper">
        <header className="flex lg:hidden items-center justify-between border-b border-[var(--border-default)] bg-[var(--bg-canvas)]/90 px-5 h-14">
          <Link href="/" className="inline-flex items-center gap-2">
            <BrandMark />
            <span className="font-editorial text-xl text-[var(--ink-primary)]">{BRAND.name}</span>
          </Link>
          <Link href="/discover" className="text-xs font-medium text-[var(--accent)]">
            Explore
          </Link>
        </header>

        <div className="flex flex-1 items-center justify-center px-6 py-12 lg:px-12">
          <div className={`w-full ${wide ? "max-w-2xl" : "max-w-md"} animate-fade-up`}>
            <div className="mb-7">
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--accent)]">
                {eyebrow}
              </p>
              <h1 className="mt-2 font-editorial text-3xl sm:text-4xl text-[var(--ink-primary)]">
                {title}
              </h1>
              <p className="mt-2 text-sm text-[var(--ink-muted)] leading-relaxed">{subtitle}</p>
            </div>
            {children}
          </div>
        </div>
      </main>
    </div>
  );
}
