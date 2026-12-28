"use client";

import dynamic from "next/dynamic";
import { Loader2, MapPin, Search } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Button, inputClass } from "@/design-system/components";

export interface SelectedLocation {
  lat: number;
  lng: number;
  label: string;
  city?: string;
}

interface NominatimResult {
  place_id: number;
  display_name: string;
  lat: string;
  lon: string;
  address?: {
    city?: string;
    town?: string;
    village?: string;
    county?: string;
    state_district?: string;
    state?: string;
  };
}

const LeafletMap = dynamic(() => import("./LeafletMapInner"), {
  ssr: false,
  loading: () => (
    <div className="flex h-64 items-center justify-center rounded-[4px] border border-[var(--border-default)] bg-[var(--bg-subtle)] text-xs text-[var(--ink-muted)]">
      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
      Loading map...
    </div>
  ),
});

export function LocationPicker({
  value,
  onChange,
  radiusKm,
  onRadiusChange,
  showRadius = true,
  heightClass = "h-64",
  autoAskOnMount = false,
  currentLocationOnly = false,
}: {
  value: SelectedLocation | null;
  onChange: (loc: SelectedLocation) => void;
  radiusKm?: number;
  onRadiusChange?: (km: number) => void;
  showRadius?: boolean;
  heightClass?: string;
  autoAskOnMount?: boolean;
  currentLocationOnly?: boolean;
}) {
  const [query, setQuery] = useState(value?.label || "");
  const [suggestions, setSuggestions] = useState<NominatimResult[]>([]);
  const [searching, setSearching] = useState(false);
  const [locating, setLocating] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const askedRef = useRef(false);

  async function reverseGeocode(lat: number, lng: number) {
    try {
      const res = await fetch(
        `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${lat}&lon=${lng}`,
        { headers: { Accept: "application/json" } }
      );
      if (!res.ok) throw new Error();
      const data = (await res.json()) as NominatimResult;
      const city =
        data.address?.city ||
        data.address?.town ||
        data.address?.village ||
        data.address?.county ||
        data.address?.state_district ||
        "";
      const label = data.display_name || "Selected map location";
      setQuery(label);
      onChange({ lat, lng, label, city });
    } catch {
      const fallback = "Pinned map location";
      setQuery(fallback);
      onChange({ lat, lng, label: fallback });
    }
  }

  function requestCurrentLocation() {
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      setNotice(
        currentLocationOnly
          ? "Browser GPS location is unavailable. Please enable location services on this device."
          : "Browser location is unavailable. Search your area or click the map below."
      );
      return;
    }
    setLocating(true);
    setNotice(null);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        await reverseGeocode(pos.coords.latitude, pos.coords.longitude);
        setLocating(false);
      },
      () => {
        setLocating(false);
        setNotice(
          currentLocationOnly
            ? "Location permission denied. Workers must allow current GPS location in the browser to update their position."
            : "Location permission declined. Search your area or click on the map instead."
        );
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  }

  useEffect(() => {
    if (autoAskOnMount && !value && !askedRef.current) {
      askedRef.current = true;
      requestCurrentLocation();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoAskOnMount]);

  async function searchPlaces(e?: React.FormEvent) {
    if (e) e.preventDefault();
    const trimmed = query.trim();
    if (trimmed.length < 2) return;
    setSearching(true);
    setNotice(null);
    try {
      const res = await fetch(
        `https://nominatim.openstreetmap.org/search?format=jsonv2&addressdetails=1&limit=5&q=${encodeURIComponent(
          trimmed
        )}`,
        { headers: { Accept: "application/json" } }
      );
      const data = (await res.json()) as NominatimResult[];
      setSuggestions(data);
      if (data.length === 0) {
        setNotice("No matching places found. Try a broader city or area name.");
      }
    } catch {
      setNotice("Map search is temporarily unavailable. Click directly on the map.");
    } finally {
      setSearching(false);
    }
  }

  function pickSuggestion(item: NominatimResult) {
    const lat = Number(item.lat);
    const lng = Number(item.lon);
    const city =
      item.address?.city ||
      item.address?.town ||
      item.address?.village ||
      item.address?.county ||
      item.address?.state_district ||
      "";
    setQuery(item.display_name);
    setSuggestions([]);
    onChange({ lat, lng, label: item.display_name, city });
  }

  return (
    <div className="space-y-3">
      {currentLocationOnly ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-[4px] border border-[var(--border-default)] bg-[var(--bg-canvas)] px-3.5 py-2.5">
          <div className="min-w-0 flex-1 text-xs text-[var(--ink-secondary)]">
            {value ? (
              <span>
                <strong className="text-[var(--ink-primary)]">Detected current location:</strong>{" "}
                {value.label}
              </span>
            ) : (
              <span className="text-[var(--ink-muted)]">
                Workers use live GPS location only (manual area selection is disabled).
              </span>
            )}
          </div>
          <Button type="button" size="sm" loading={locating} onClick={requestCurrentLocation}>
            <MapPin className="h-3.5 w-3.5" />
            {value ? "Refresh current location" : "Use my current location"}
          </Button>
        </div>
      ) : (
        <div className="flex flex-col sm:flex-row gap-2">
          <div className="relative flex-1">
            <input
              className={inputClass}
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                if (suggestions.length) setSuggestions([]);
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  searchPlaces();
                }
              }}
              placeholder="Search area, neighborhood, or city (OpenStreetMap)..."
              aria-label="Search location"
            />
            {suggestions.length > 0 && (
              <ul className="absolute z-40 mt-1 w-full rounded-[4px] border border-[var(--border-strong)] bg-[var(--bg-surface)] shadow-md max-h-56 overflow-y-auto divide-y divide-[var(--border-default)]">
                {suggestions.map((item) => (
                  <li key={item.place_id}>
                    <button
                      type="button"
                      onClick={() => pickSuggestion(item)}
                      className="w-full px-3 py-2 text-left text-xs text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)] cursor-pointer"
                    >
                      {item.display_name}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            loading={searching}
            onClick={() => searchPlaces()}
          >
            <Search className="h-3.5 w-3.5" />
            Search
          </Button>
          <Button type="button" size="sm" loading={locating} onClick={requestCurrentLocation}>
            <MapPin className="h-3.5 w-3.5" />
            Use my location
          </Button>
        </div>
      )}

      {notice && <p className="text-xs text-[var(--earth)]">{notice}</p>}

      {showRadius && radiusKm !== undefined && onRadiusChange && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-[4px] border border-[var(--border-default)] bg-[var(--bg-canvas)] px-3.5 py-2.5">
          <span className="text-xs font-medium text-[var(--ink-secondary)]">
            Search radius: <strong className="font-mono text-[var(--accent)]">{radiusKm} km</strong>
          </span>
          <div className="flex items-center gap-3 flex-1 max-w-xs">
            <input
              type="range"
              min={2}
              max={100}
              step={1}
              value={radiusKm}
              onChange={(e) => onRadiusChange(Number(e.target.value))}
              className="w-full accent-[var(--accent)] cursor-pointer"
              aria-label="Search radius in kilometers"
            />
          </div>
        </div>
      )}

      <div className={`overflow-hidden rounded-[4px] border border-[var(--border-default)] ${heightClass}`}>
        <LeafletMap
          lat={value?.lat ?? 20.5937}
          lng={value?.lng ?? 78.9629}
          hasPin={Boolean(value)}
          radiusKm={showRadius ? radiusKm ?? 15 : 0}
          interactive={!currentLocationOnly}
          onPick={(lat, lng) => {
            if (!currentLocationOnly) reverseGeocode(lat, lng);
          }}
        />
      </div>

      <p className="text-[11px] text-[var(--ink-muted)]">
        {currentLocationOnly
          ? value
            ? "Location locked to your current GPS position (read-only preview)."
            : "Click 'Use my current location' to capture your live GPS position."
          : value
          ? `Pinned location: ${value.label}`
          : "Allow location access, search an address, or click anywhere on the map to drop a pin."}{" "}
        · Free map data © OpenStreetMap contributors.
      </p>
    </div>
  );
}
