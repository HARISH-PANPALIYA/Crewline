"use client";

import Link from "next/link";
import { MapPin, Search, ShieldCheck, Star } from "lucide-react";
import { useEffect, useState } from "react";
import { PublicHeader } from "@/components/AppShell";
import {
  Badge,
  Button,
  EmptyState,
  ErrorBanner,
  Field,
  inputClass,
  LoadingState,
  Panel,
  statusTone,
} from "@/design-system/components";
import { apiFetch, formatMoneyMinor } from "@/lib/api";
import type { MatchResult, ServiceItem, SkillItem } from "@/lib/types";

export default function DiscoverPage() {
  const [services, setServices] = useState<ServiceItem[]>([]);
  const [skills, setSkills] = useState<SkillItem[]>([]);
  const [serviceId, setServiceId] = useState("");
  const [selectedSkills, setSelectedSkills] = useState<string[]>([]);
  const [lat, setLat] = useState("12.9716");
  const [lng, setLng] = useState("77.5946");
  const [radiusKm, setRadiusKm] = useState("25");
  const [results, setResults] = useState<MatchResult[] | null>(null);
  const [weights, setWeights] = useState<Record<string, number> | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([
      apiFetch<ServiceItem[]>("/services", { skipAuth: true }),
      apiFetch<SkillItem[]>("/services/skills", { skipAuth: true }),
    ])
      .then(([svcs, sks]) => {
        setServices(svcs);
        setSkills(sks);
        if (svcs.length > 0) setServiceId(svcs[0].id);
      })
      .catch(() => setError("Unable to load service catalog."));
  }, []);

  async function runSearch(e?: React.FormEvent) {
    if (e) e.preventDefault();
    if (!serviceId) {
      setError("Select a service before searching.");
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({
        service_id: serviceId,
        lat,
        lng,
        radius_km: radiusKm,
      });
      for (const sid of selectedSkills) params.append("skill_ids", sid);
      const data = await apiFetch<{
        items: MatchResult[];
        weights_used: Record<string, number>;
      }>(`/matching/search?${params.toString()}`, { skipAuth: true });
      setResults(data.items);
      setWeights(data.weights_used);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Search failed.");
    } finally {
      setLoading(false);
    }
  }

  function useBrowserLocation() {
    if (!navigator.geolocation) {
      setError("Geolocation is not supported in this browser.");
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLat(pos.coords.latitude.toFixed(5));
        setLng(pos.coords.longitude.toFixed(5));
      },
      () => setError("Could not read your location. You can enter coordinates manually.")
    );
  }

  return (
    <div className="min-h-screen bg-[var(--bg-canvas)]">
      <PublicHeader />
      <main className="mx-auto max-w-7xl px-6 py-10 space-y-6">
        <div>
          <h1 className="font-editorial text-3xl text-[var(--ink-primary)]">
            Discover Professionals
          </h1>
          <p className="mt-1 text-sm text-[var(--ink-muted)]">
            PostGIS geospatial matching scored by skill fit, distance, availability, rating,
            experience, and verification status.
          </p>
        </div>

        <Panel>
          <form onSubmit={runSearch} className="grid gap-4 md:grid-cols-5 items-end">
            <div className="md:col-span-2">
              <Field label="Service">
                <select
                  className={inputClass}
                  value={serviceId}
                  onChange={(e) => setServiceId(e.target.value)}
                >
                  {services.length === 0 && <option value="">No services published yet</option>}
                  {services.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} {s.category_name ? `(${s.category_name})` : ""}
                    </option>
                  ))}
                </select>
              </Field>
            </div>
            <Field label="Latitude">
              <input
                type="number"
                step="any"
                className={inputClass}
                value={lat}
                onChange={(e) => setLat(e.target.value)}
                required
              />
            </Field>
            <Field label="Longitude">
              <input
                type="number"
                step="any"
                className={inputClass}
                value={lng}
                onChange={(e) => setLng(e.target.value)}
                required
              />
            </Field>
            <Field label="Radius (km)">
              <input
                type="number"
                min="1"
                max="200"
                className={inputClass}
                value={radiusKm}
                onChange={(e) => setRadiusKm(e.target.value)}
                required
              />
            </Field>

            {skills.length > 0 && (
              <div className="md:col-span-5">
                <span className="block text-xs font-medium uppercase tracking-wider text-[var(--ink-secondary)] mb-2">
                  Filter by skills (optional)
                </span>
                <div className="flex flex-wrap gap-2">
                  {skills.map((sk) => {
                    const active = selectedSkills.includes(sk.id);
                    return (
                      <button
                        type="button"
                        key={sk.id}
                        onClick={() =>
                          setSelectedSkills((prev) =>
                            active ? prev.filter((id) => id !== sk.id) : [...prev, sk.id]
                          )
                        }
                        className={`rounded-[3px] border px-2.5 py-1 text-xs cursor-pointer transition-colors ${
                          active
                            ? "border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)] font-medium"
                            : "border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--ink-secondary)]"
                        }`}
                      >
                        {sk.name}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="md:col-span-5 flex flex-wrap gap-3 pt-1">
              <Button type="submit" loading={loading} disabled={!serviceId}>
                <Search className="h-4 w-4" />
                Run Match Search
              </Button>
              <Button type="button" variant="secondary" onClick={useBrowserLocation}>
                <MapPin className="h-4 w-4" />
                Use current location
              </Button>
            </div>
          </form>
        </Panel>

        {error && <ErrorBanner message={error} />}

        {weights && (
          <div className="flex flex-wrap items-center gap-3 text-xs text-[var(--ink-muted)]">
            <span className="font-medium text-[var(--ink-secondary)]">Active ranking weights:</span>
            {Object.entries(weights).map(([k, v]) => (
              <span key={k} className="font-mono">
                {k}:{Math.round(v * 100)}%
              </span>
            ))}
          </div>
        )}

        {loading ? (
          <LoadingState label="Querying PostGIS service areas..." />
        ) : results === null ? (
          <EmptyState
            title="Ready to search"
            description="Choose a service, location, and radius above to find eligible professionals covering your area."
          />
        ) : results.length === 0 ? (
          <EmptyState
            title="No matching professionals found"
            description="No active professionals matched your service, verification, and geographic radius criteria. Try widening your radius or check back later."
          />
        ) : (
          <div className="space-y-3">
            {results.map((item) => (
              <div
                key={item.professional_id}
                className="flex flex-col md:flex-row md:items-center justify-between gap-4 rounded-[4px] border border-[var(--border-default)] bg-[var(--bg-surface)] p-5"
              >
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <Link
                      href={`/professionals/${item.professional_id}`}
                      className="text-base font-semibold text-[var(--ink-primary)] hover:text-[var(--accent)]"
                    >
                      {item.display_name}
                    </Link>
                    <Badge tone={statusTone(item.verification_status)}>
                      {item.verification_status === "VERIFIED" && (
                        <ShieldCheck className="h-3 w-3 mr-1" />
                      )}
                      {item.verification_status}
                    </Badge>
                  </div>
                  <p className="text-xs text-[var(--ink-secondary)]">{item.headline}</p>
                  <div className="flex flex-wrap items-center gap-4 text-xs text-[var(--ink-muted)] pt-1">
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="h-3.5 w-3.5" />
                      {item.city || "Service area"}
                      {item.distance_km !== null ? ` · ~${item.distance_km} km away` : ""}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Star className="h-3.5 w-3.5 text-[var(--earth)]" />
                      {item.review_count > 0
                        ? `${item.average_rating.toFixed(1)} (${item.review_count})`
                        : "No reviews yet"}
                    </span>
                    <span>{item.years_experience} yrs exp</span>
                    <span>{item.completed_booking_count} completed</span>
                  </div>
                </div>

                <div className="flex md:flex-col items-center md:items-end justify-between gap-2 shrink-0">
                  <div className="text-right">
                    <div className="font-mono text-lg font-semibold text-[var(--accent)]">
                      {item.match_score.toFixed(1)}
                      <span className="text-xs font-normal text-[var(--ink-muted)]"> / 100</span>
                    </div>
                    <div className="text-xs text-[var(--ink-muted)]">
                      {formatMoneyMinor(item.base_rate_minor, item.currency_code)} ·{" "}
                      {item.pricing_model.toLowerCase()}
                    </div>
                  </div>
                  <Link href={`/professionals/${item.professional_id}?service=${serviceId}`}>
                    <Button size="sm">View & Book</Button>
                  </Link>
                </div>
              </div>
            ))}
          </div>
        )}
      </main>
    </div>
  );
}
