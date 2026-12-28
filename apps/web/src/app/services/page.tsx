"use client";

import Link from "next/link";
import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { PublicHeader } from "@/components/AppShell";
import { Badge, Button, EmptyState, LoadingState, Panel } from "@/design-system/components";
import { apiFetch } from "@/lib/api";
import type { Category, ServiceItem } from "@/lib/types";

function ServicesContent() {
  const sp = useSearchParams();
  const initialCat = sp.get("category") || "";
  const [categories, setCategories] = useState<Category[]>([]);
  const [services, setServices] = useState<ServiceItem[]>([]);
  const [activeCat, setActiveCat] = useState(initialCat);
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

  const filtered = activeCat
    ? services.filter((s) => s.category_id === activeCat)
    : services;

  return (
    <main className="mx-auto max-w-7xl px-6 py-10 space-y-6">
      <div>
        <h1 className="font-editorial text-3xl text-[var(--ink-primary)]">Service Catalog</h1>
        <p className="mt-1 text-sm text-[var(--ink-muted)]">
          Verified marketplace categories and standardized service definitions.
        </p>
      </div>

      {categories.length > 0 && (
        <div className="flex flex-wrap gap-2">
          <Button
            size="sm"
            variant={activeCat === "" ? "primary" : "secondary"}
            onClick={() => setActiveCat("")}
          >
            All categories
          </Button>
          {categories.map((cat) => (
            <Button
              key={cat.id}
              size="sm"
              variant={activeCat === cat.id ? "primary" : "secondary"}
              onClick={() => setActiveCat(cat.id)}
            >
              {cat.name}
            </Button>
          ))}
        </div>
      )}

      {loading ? (
        <LoadingState label="Loading catalog..." />
      ) : filtered.length === 0 ? (
        <EmptyState
          title="No services available"
          description="No services have been published in this category yet. Platform administrators manage the service catalog from the Admin Console."
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {filtered.map((svc) => (
            <Panel key={svc.id} className="flex flex-col">
              <div className="flex items-start justify-between gap-2">
                <h2 className="text-base font-semibold text-[var(--ink-primary)]">{svc.name}</h2>
                {svc.requires_verification && <Badge tone="accent">Verified Pro</Badge>}
              </div>
              <p className="mt-1 text-[11px] uppercase tracking-wider text-[var(--ink-muted)]">
                {svc.category_name || "General"} · ~{svc.default_duration_minutes} min
              </p>
              <p className="mt-3 text-xs leading-relaxed text-[var(--ink-secondary)]">
                {svc.description || "Standard skilled service offered by verified professionals."}
              </p>
              <div className="mt-5">
                <Link href={`/discover`}>
                  <Button variant="secondary" size="sm" className="w-full">
                    Search available professionals
                  </Button>
                </Link>
              </div>
            </Panel>
          ))}
        </div>
      )}
    </main>
  );
}

export default function ServicesPage() {
  return (
    <div className="min-h-screen bg-[var(--bg-canvas)]">
      <PublicHeader />
      <Suspense fallback={<LoadingState />}>
        <ServicesContent />
      </Suspense>
    </div>
  );
}
