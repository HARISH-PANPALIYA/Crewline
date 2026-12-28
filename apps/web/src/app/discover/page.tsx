"use client";

import Link from "next/link";
import { MapPin, Search, ShieldCheck, Star } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { PublicHeader } from "@/components/AppShell";
import { PublicFooter } from "@/components/PublicFooter";
import { LocationPicker, type SelectedLocation } from "@/components/LocationPicker";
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
import type { Category, MatchResult, ServiceItem, SkillItem } from "@/lib/types";

export default function DiscoverPage() {
  const [categories, setCategories] = useState<Category[]>([]);
  const [services, setServices] = useState<ServiceItem[]>([]);
  const [skills, setSkills] = useState<SkillItem[]>([]);
  const [categoryId, setCategoryId] = useState("");
  const [serviceId, setServiceId] = useState("");
  const [customQuery, setCustomQuery] = useState("");
  const [selectedSkills, setSelectedSkills] = useState<string[]>([]);
  const [verifiedOnly, setVerifiedOnly] = useState(false);
  const [location, setLocation] = useState<SelectedLocation | null>(null);
  const [radiusKm, setRadiusKm] = useState(25);
  const [results, setResults] = useState<MatchResult[] | null>(null);
  const [nearbyFallbackCount, setNearbyFallbackCount] = useState<number>(0);
  const [weights, setWeights] = useState<Record<string, number> | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [autoSearched, setAutoSearched] = useState(false);

  useEffect(() => {
    Promise.all([
      apiFetch<Category[]>("/services/categories", { skipAuth: true }),
      apiFetch<ServiceItem[]>("/services", { skipAuth: true }),
      apiFetch<SkillItem[]>("/services/skills", { skipAuth: true }),
    ])
      .then(([cats, svcs, sks]) => {
        setCategories(cats);
        setServices(svcs);
        setSkills(sks);
      })
      .catch(() => setError("Unable to load service catalog."));
  }, []);

  const selectedCategory = useMemo(
    () => categories.find((c) => c.id === categoryId) || null,
    [categories, categoryId]
  );

  const visibleServices = useMemo(
    () => (categoryId ? services.filter((s) => s.category_id === categoryId) : services),
    [categoryId, services]
  );

  const visibleSkills = useMemo(
    () => (categoryId ? skills.filter((sk) => sk.category_id === categoryId) : []),
    [categoryId, skills]
  );

  async function executeSearch(opts: {
    loc: SelectedLocation;
    catId: string;
    svcId: string;
    q: string;
    skills: string[];
    rad: number;
    verOnly: boolean;
  }) {
    setLoading(true);
    setError(null);
    setNearbyFallbackCount(0);
    try {
      const params = new URLSearchParams({
        lat: String(opts.loc.lat),
        lng: String(opts.loc.lng),
        radius_km: String(opts.rad),
        verified_only: String(opts.verOnly),
      });
      if (opts.catId) params.set("category_id", opts.catId);
      if (opts.svcId) params.set("service_id", opts.svcId);
      if (opts.q.trim()) params.set("q", opts.q.trim());
      for (const sid of opts.skills) params.append("skill_ids", sid);

      const data = await apiFetch<{
        items: MatchResult[];
        weights_used: Record<string, number>;
      }>(`/matching/search?${params.toString()}`, { skipAuth: true });
      setResults(data.items);
      setWeights(data.weights_used);

      // If filtered search returned 0, check real unfiltered count within the same radius
      const hasFilters = Boolean(opts.catId || opts.svcId || opts.q.trim() || opts.skills.length);
      if (data.items.length === 0 && hasFilters) {
        try {
          const allParams = new URLSearchParams({
            lat: String(opts.loc.lat),
            lng: String(opts.loc.lng),
            radius_km: String(opts.rad),
            verified_only: "false",
          });
          const allData = await apiFetch<{ total: number }>(
            `/matching/search?${allParams.toString()}`,
            { skipAuth: true }
          );
          setNearbyFallbackCount(allData.total || 0);
        } catch {
          setNearbyFallbackCount(0);
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Search failed.");
    } finally {
      setLoading(false);
    }
  }

  async function runSearch(e?: React.FormEvent) {
    if (e) e.preventDefault();
    if (!location) {
      setError("Please allow your current location, search an address, or click a point on the map.");
      return;
    }
    await executeSearch({
      loc: location,
      catId: categoryId,
      svcId: serviceId,
      q: customQuery,
      skills: selectedSkills,
      rad: radiusKm,
      verOnly: verifiedOnly,
    });
  }

  function showAllNearby() {
    if (!location) return;
    setCategoryId("");
    setServiceId("");
    setCustomQuery("");
    setSelectedSkills([]);
    setVerifiedOnly(false);
    executeSearch({
      loc: location,
      catId: "",
      svcId: "",
      q: "",
      skills: [],
      rad: radiusKm,
      verOnly: false,
    });
  }

  // Automatically show real nearby active workers as soon as GPS location is detected
  useEffect(() => {
    if (location && !autoSearched && results === null) {
      setAutoSearched(true);
      executeSearch({
        loc: location,
        catId: categoryId,
        svcId: serviceId,
        q: customQuery,
        skills: selectedSkills,
        rad: radiusKm,
        verOnly: verifiedOnly,
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location]);

  return (
    <div className="min-h-screen flex flex-col bg-[var(--bg-canvas)]">
      <PublicHeader />
      <main className="flex-1 mx-auto w-full max-w-7xl px-5 sm:px-6 lg:px-8 py-10 space-y-6">
        <div className="border-b border-[var(--border-default)] pb-5">
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--accent)]">
            Discovery &amp; Matching
          </p>
          <h1 className="mt-1 font-editorial text-3xl sm:text-4xl text-[var(--ink-primary)]">
            Find Skilled Workers Near You
          </h1>
          <p className="mt-1.5 max-w-2xl text-sm text-[var(--ink-muted)]">
            Pick a broad domain (like Electrical or AC &amp; HVAC), choose a specific task or
            describe your issue in your own words, and match with nearby Active workers in ₹ (INR).
          </p>
        </div>

        <Panel>
          <form onSubmit={runSearch} className="space-y-5">
            {/* Step 1: Broad Domain */}
            <div className="space-y-2">
              <span className="block text-xs font-semibold uppercase tracking-wider text-[var(--ink-secondary)]">
                1. Choose a Trade Domain
              </span>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setCategoryId("");
                    setServiceId("");
                    setSelectedSkills([]);
                  }}
                  className={`rounded-[4px] border px-3 py-1.5 text-xs font-medium cursor-pointer transition-colors ${
                    categoryId === ""
                      ? "border-[var(--accent)] bg-[var(--accent)] text-white"
                      : "border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--ink-secondary)] hover:bg-[var(--bg-subtle)]"
                  }`}
                >
                  All Domains
                </button>
                {categories.map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => {
                      setCategoryId(cat.id);
                      setServiceId("");
                      setSelectedSkills([]);
                    }}
                    className={`rounded-[4px] border px-3 py-1.5 text-xs font-medium cursor-pointer transition-colors ${
                      categoryId === cat.id
                        ? "border-[var(--accent)] bg-[var(--accent)] text-white"
                        : "border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--ink-secondary)] hover:bg-[var(--bg-subtle)]"
                    }`}
                  >
                    {cat.name}
                  </button>
                ))}
              </div>
            </div>

            {/* Step 2: Sub-tasks inside domain OR custom query */}
            <div className="space-y-3 rounded-[4px] border border-[var(--border-default)] bg-[var(--bg-canvas)] p-4">
              <div className="space-y-2">
                <span className="block text-xs font-semibold uppercase tracking-wider text-[var(--ink-secondary)]">
                  2.{" "}
                  {selectedCategory
                    ? `Pick a ${selectedCategory.name} Task (or leave as Any Task)`
                    : "Pick a Specific Task (optional)"}
                </span>
                {selectedCategory ? (
                  <div className="flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      onClick={() => setServiceId("")}
                      className={`rounded-[3px] border px-2.5 py-1 text-xs cursor-pointer transition-colors ${
                        serviceId === ""
                          ? "border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)] font-medium"
                          : "border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--ink-secondary)]"
                      }`}
                    >
                      Any {selectedCategory.name} task
                    </button>
                    {visibleServices.map((svc) => (
                      <button
                        key={svc.id}
                        type="button"
                        onClick={() => setServiceId(svc.id)}
                        className={`rounded-[3px] border px-2.5 py-1 text-xs cursor-pointer transition-colors ${
                          serviceId === svc.id
                            ? "border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)] font-medium"
                            : "border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--ink-secondary)]"
                        }`}
                      >
                        {svc.name}
                      </button>
                    ))}
                  </div>
                ) : (
                  <p className="text-[11px] text-[var(--ink-muted)]">
                    Select a domain above to see pre-written tasks, or describe your problem below
                    to search across all domains.
                  </p>
                )}
              </div>

              <Field
                label="Or write what you need help with (custom query)"
                hint="Example: 'MCB keeps tripping in kitchen', 'air cooler motor noisy', 'ceiling fan installation'"
              >
                <input
                  className={inputClass}
                  value={customQuery}
                  onChange={(e) => setCustomQuery(e.target.value)}
                  placeholder="Describe the repair or job you need a worker for..."
                />
              </Field>
            </div>

            {visibleSkills.length > 0 && (
              <div>
                <span className="block text-xs font-medium uppercase tracking-wider text-[var(--ink-secondary)] mb-2">
                  Filter by specific skills (optional)
                </span>
                <div className="flex flex-wrap gap-2">
                  {visibleSkills.map((sk) => {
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

            <div className="space-y-1.5">
              <span className="block text-xs font-semibold uppercase tracking-wider text-[var(--ink-secondary)]">
                3. Your Location &amp; Search Radius
              </span>
              <LocationPicker
                value={location}
                onChange={setLocation}
                radiusKm={radiusKm}
                onRadiusChange={setRadiusKm}
                showRadius
                autoAskOnMount
                heightClass="h-72"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <label className="flex items-center gap-2 text-xs text-[var(--ink-secondary)] cursor-pointer">
                <input
                  type="checkbox"
                  checked={verifiedOnly}
                  onChange={(e) => setVerifiedOnly(e.target.checked)}
                />
                Show verified workers only
              </label>

              <div className="flex flex-wrap items-center gap-2">
                {(categoryId || serviceId || customQuery.trim() || selectedSkills.length > 0) && (
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={showAllNearby}
                    disabled={!location || loading}
                  >
                    Reset Filters
                  </Button>
                )}
                <Button type="submit" loading={loading} disabled={!location}>
                  <Search className="h-4 w-4" />
                  Find Workers Within {radiusKm} km
                </Button>
              </div>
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
          <LoadingState label={`Searching within ${radiusKm} km...`} />
        ) : results === null ? (
          <EmptyState
            title="Pick your domain and location to match workers"
            description="Choose a broad domain (or write a query), set your location and radius on the map, and click Find Workers."
          />
        ) : results.length === 0 ? (
          <EmptyState
            title={`No active workers found within ${radiusKm} km`}
            description={
              nearbyFallbackCount > 0
                ? `No active workers matched ${
                    selectedCategory ? selectedCategory.name : "your current filters"
                  }${
                    selectedSkills.length ? " with those selected skills" : ""
                  }${
                    customQuery.trim() ? ` for "${customQuery.trim()}"` : ""
                  }. However, ${nearbyFallbackCount} active worker${
                    nearbyFallbackCount === 1 ? " is" : "s are"
                  } available within ${radiusKm} km in other domains.`
                : selectedCategory
                ? `No active workers offering ${selectedCategory.name}${
                    selectedSkills.length ? " with those selected skills" : ""
                  } matched within ${radiusKm} km. Try switching to 'All Domains', clearing the skill filter, or increasing your search radius.`
                : "Try increasing your search radius, clearing filters, or unchecking 'Show verified workers only'. Only Active real workers are displayed."
            }
            action={
              nearbyFallbackCount > 0 ? (
                <Button size="sm" onClick={showAllNearby}>
                  Show {nearbyFallbackCount} Active Worker
                  {nearbyFallbackCount === 1 ? "" : "s"} Nearby
                </Button>
              ) : undefined
            }
          />
        ) : (
          <div className="space-y-3">
            {results.map((item) => {
              const targetService = serviceId || item.matched_service_id || "";
              const qParams = new URLSearchParams();
              if (targetService) qParams.set("service", targetService);
              if (customQuery.trim()) qParams.set("q", customQuery.trim());
              const href = `/professionals/${item.professional_id}${
                qParams.toString() ? `?${qParams.toString()}` : ""
              }`;

              return (
                <div
                  key={item.professional_id}
                  className="card-interactive flex flex-col md:flex-row md:items-center justify-between gap-4 rounded-[8px] border border-[var(--border-default)] bg-[var(--bg-surface)] p-5 hover:border-[var(--accent)]/60"
                >
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <Link
                        href={href}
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
                      <Badge tone="success">ACTIVE</Badge>
                    </div>
                    <p className="text-xs text-[var(--ink-secondary)]">{item.headline}</p>
                    {item.matched_services && item.matched_services.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 pt-0.5">
                        {item.matched_services.map((sname) => (
                          <span
                            key={sname}
                            className="rounded-[3px] border border-[var(--border-default)] bg-[var(--bg-canvas)] px-2 py-0.5 text-[11px] text-[var(--ink-secondary)]"
                          >
                            {sname}
                          </span>
                        ))}
                      </div>
                    )}
                    <div className="flex flex-wrap items-center gap-4 text-xs text-[var(--ink-muted)] pt-1">
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="h-3.5 w-3.5" />
                        {item.city || "Service area"}
                        {item.distance_km !== null
                          ? item.distance_km === 0
                            ? " · Nearby (< 0.1 km)"
                            : ` · ~${item.distance_km} km away`
                          : ""}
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
                    <Link href={href}>
                      <Button size="sm">View &amp; Book</Button>
                    </Link>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </main>
      <PublicFooter />
    </div>
  );
}
