"use client";

import Image from "next/image";
import Link from "next/link";
import { ArrowRight, Clock, Search, ShieldCheck } from "lucide-react";
import { Suspense, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { PublicHeader } from "@/components/AppShell";
import { PublicFooter } from "@/components/PublicFooter";
import {
  Badge,
  Button,
  EmptyState,
  inputClass,
  LoadingState,
  PageHeader,
  Skeleton,
} from "@/design-system/components";
import { apiFetch } from "@/lib/api";
import { getCategoryMedia } from "@/lib/category-media";
import type { Category, ServiceItem } from "@/lib/types";

function ServicesContent() {
  const sp = useSearchParams();
  const initialCat = sp.get("category") || "";
  const [categories, setCategories] = useState<Category[]>([]);
  const [services, setServices] = useState<ServiceItem[]>([]);
  const [activeCat, setActiveCat] = useState(initialCat);
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([
      apiFetch<Category[]>("/services/categories", { skipAuth: true }),
      apiFetch<ServiceItem[]>("/services", { skipAuth: true }),
    ])
      .then(([cats, svcs]) => {
        setCategories(cats);
        setServices(svcs);
      })
      .finally(() => setLoading(false));
  }, []);

  const selectedCategory = useMemo(
    () => categories.find((c) => c.id === activeCat) || null,
    [categories, activeCat]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return services.filter((s) => {
      if (activeCat && s.category_id !== activeCat) return false;
      if (!q) return true;
      return (
        s.name.toLowerCase().includes(q) ||
        s.description.toLowerCase().includes(q) ||
        (s.category_name || "").toLowerCase().includes(q)
      );
    });
  }, [services, activeCat, query]);

  const activeMedia = selectedCategory
    ? getCategoryMedia(selectedCategory.name, selectedCategory.slug)
    : null;

  return (
    <main className="mx-auto max-w-7xl px-5 sm:px-6 lg:px-8 py-10 lg:py-14 space-y-8">
      <PageHeader
        eyebrow="Live Marketplace Catalog"
        title="Service Directory"
        description="Browse every trade discipline and standardized service published on Crewline. Select any task to discover active professionals near you."
        actions={
          <Link href="/discover">
            <Button size="sm">
              Open Map Search
              <ArrowRight className="h-3.5 w-3.5" />
            </Button>
          </Link>
        }
      />

      {/* Category banner photo when a specific domain is selected */}
      {selectedCategory && activeMedia?.image && (
        <div className="grid overflow-hidden rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-surface)] shadow-[var(--shadow-sm)] md:grid-cols-12">
          <div className="md:col-span-5 relative aspect-[16/9] md:aspect-auto md:min-h-[200px]">
            <Image
              src={activeMedia.image}
              alt={activeMedia.alt}
              fill
              className="object-cover"
            />
          </div>
          <div className="md:col-span-7 flex flex-col justify-center p-6 lg:p-8">
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--accent)]">
              Selected Domain
            </p>
            <h2 className="mt-1 font-editorial text-3xl text-[var(--ink-primary)]">
              {selectedCategory.name}
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-[var(--ink-secondary)]">
              {selectedCategory.description ||
                "Explore verified professionals and standardized tasks within this discipline."}
            </p>
          </div>
        </div>
      )}

      {/* Search & Category Filters */}
      <div className="space-y-4">
        <div className="relative max-w-md">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--ink-muted)]" />
          <input
            className={`${inputClass} pl-9`}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter tasks (e.g. fan, leak, AC, wiring)..."
            aria-label="Filter services"
          />
        </div>

        {categories.length > 0 && (
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setActiveCat("")}
              className={`rounded-[6px] border px-3 py-1.5 text-xs font-medium cursor-pointer transition-colors ${
                activeCat === ""
                  ? "border-[var(--accent)] bg-[var(--accent)] text-white"
                  : "border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--ink-secondary)] hover:bg-[var(--bg-subtle)]"
              }`}
            >
              All domains ({services.length})
            </button>
            {categories.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setActiveCat(cat.id)}
                className={`rounded-[6px] border px-3 py-1.5 text-xs font-medium cursor-pointer transition-colors ${
                  activeCat === cat.id
                    ? "border-[var(--accent)] bg-[var(--accent)] text-white"
                    : "border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--ink-secondary)] hover:bg-[var(--bg-subtle)]"
                }`}
              >
                {cat.name}
              </button>
            ))}
          </div>
        )}
      </div>

      {loading ? (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3, 4, 5, 6].map((n) => (
            <Skeleton key={n} className="h-44" />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <EmptyState
          title="No services match"
          description="Try clearing your search or selecting a different trade domain."
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {filtered.map((svc) => (
            <article
              key={svc.id}
              className="card-interactive flex flex-col justify-between rounded-[8px] border border-[var(--border-default)] bg-[var(--bg-surface)] p-5"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <span className="text-[10.5px] font-semibold uppercase tracking-[0.12em] text-[var(--earth)]">
                    {svc.category_name || "General"}
                  </span>
                  {svc.requires_verification && (
                    <Badge tone="teal">
                      <ShieldCheck className="h-3 w-3" />
                      Verified
                    </Badge>
                  )}
                </div>
                <h2 className="mt-2 text-base font-semibold text-[var(--ink-primary)]">
                  {svc.name}
                </h2>
                <p className="mt-2 text-xs leading-relaxed text-[var(--ink-secondary)]">
                  {svc.description || "Standard skilled service offered by independent professionals."}
                </p>
              </div>
              <div className="mt-5 flex items-center justify-between border-t border-[var(--border-default)] pt-3.5">
                <span className="inline-flex items-center gap-1 text-[11px] text-[var(--ink-muted)] font-mono">
                  <Clock className="h-3 w-3" />~{svc.default_duration_minutes} min
                </span>
                <Link
                  href="/discover"
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--accent)] hover:underline"
                >
                  Find workers
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            </article>
          ))}
        </div>
      )}
    </main>
  );
}

export default function ServicesPage() {
  return (
    <div className="min-h-screen flex flex-col bg-[var(--bg-canvas)]">
      <PublicHeader />
      <div className="flex-1">
        <Suspense fallback={<LoadingState />}>
          <ServicesContent />
        </Suspense>
      </div>
      <PublicFooter />
    </div>
  );
}
