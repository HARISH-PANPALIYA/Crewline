"use client";

import dynamic from "next/dynamic";
import { ExternalLink, Loader2, MapPin, Navigation, RefreshCw } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { Button } from "@/design-system/components";
import { apiFetch } from "@/lib/api";

interface LiveRouteResponse {
  booking_id: string;
  reference_code: string;
  status: string;
  service_name: string;
  customer_name: string;
  address_line1: string;
  city: string;
  customer_lat: number;
  customer_lng: number;
  professional_id: string;
  professional_name: string;
  worker_lat: number | null;
  worker_lng: number | null;
  direct_distance_km: number | null;
  worker_location_updated_at: string | null;
}

const LiveRouteMapCanvas = dynamic(() => import("./LiveRouteMapInner"), {
  ssr: false,
  loading: () => (
    <div className="flex h-72 items-center justify-center rounded-[4px] border border-[var(--border-default)] bg-[var(--bg-subtle)] text-xs text-[var(--ink-muted)]">
      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
      Loading live route map...
    </div>
  ),
});

export function LiveRouteMap({
  bookingId,
  viewerRole,
}: {
  bookingId: string;
  viewerRole: "customer" | "professional";
}) {
  const [data, setData] = useState<LiveRouteResponse | null>(null);
  const [routeCoords, setRouteCoords] = useState<[number, number][] | null>(null);
  const [isRoadRoute, setIsRoadRoute] = useState(false);
  const [roadKm, setRoadKm] = useState<number | null>(null);
  const [etaMin, setEtaMin] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [updatingGps, setUpdatingGps] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const [stopped, setStopped] = useState(false);

  const fetchRoute = useCallback(async () => {
    setError(null);
    try {
      const res = await apiFetch<LiveRouteResponse>(`/bookings/${bookingId}/live-route`);
      setData(res);
      setStopped(false);

      if (res.worker_lat !== null && res.worker_lng !== null) {
        // Skip external OSRM lookup when both pins are essentially identical (< 50 m)
        if (res.direct_distance_km !== null && res.direct_distance_km < 0.05) {
          setRouteCoords(null);
          setIsRoadRoute(false);
          setRoadKm(res.direct_distance_km);
          setEtaMin(0);
          return;
        }
        try {
          const osrmUrl = `https://router.project-osrm.org/route/v1/driving/${res.worker_lng},${res.worker_lat};${res.customer_lng},${res.customer_lat}?overview=full&geometries=geojson`;
          const r = await fetch(osrmUrl);
          if (!r.ok) throw new Error("OSRM unavailable");
          const json = (await r.json()) as {
            routes?: {
              distance: number;
              duration: number;
              geometry?: { coordinates: [number, number][] };
            }[];
          };
          const best = json.routes?.[0];
          if (best?.geometry?.coordinates && best.geometry.coordinates.length >= 2) {
            // GeoJSON is [lng, lat]; Leaflet expects [lat, lng]
            const latLngs: [number, number][] = best.geometry.coordinates.map(([lng, lat]) => [
              lat,
              lng,
            ]);
            setRouteCoords(latLngs);
            setIsRoadRoute(true);
            setRoadKm(Number((best.distance / 1000).toFixed(2)));
            setEtaMin(Math.max(1, Math.round(best.duration / 60)));
          } else {
            throw new Error("No route returned");
          }
        } catch {
          setRouteCoords(null);
          setIsRoadRoute(false);
          setRoadKm(res.direct_distance_km);
          setEtaMin(null);
        }
      } else {
        setRouteCoords(null);
        setIsRoadRoute(false);
        setRoadKm(null);
        setEtaMin(null);
      }
    } catch (err) {
      const status = (err as { status?: number })?.status;
      if (status === 409 || status === 403 || status === 404) {
        setStopped(true);
      }
      setError(err instanceof Error ? err.message : "Could not load live route.");
    } finally {
      setLoading(false);
    }
  }, [bookingId]);

  useEffect(() => {
    fetchRoute();
  }, [fetchRoute]);

  useEffect(() => {
    if (stopped) return;
    const timer = setInterval(fetchRoute, 15000);
    return () => clearInterval(timer);
  }, [fetchRoute, stopped]);

  function pushWorkerLiveGps() {
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      setError("Browser GPS is unavailable on this device.");
      return;
    }
    setUpdatingGps(true);
    setStatusMsg(null);
    setError(null);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        try {
          await apiFetch("/professionals/me/location", {
            method: "PATCH",
            body: JSON.stringify({
              lat: pos.coords.latitude,
              lng: pos.coords.longitude,
            }),
          });
          setStatusMsg("Your live GPS location was updated and shared with the customer.");
          await fetchRoute();
        } catch (err) {
          setError(err instanceof Error ? err.message : "Could not update live GPS.");
        } finally {
          setUpdatingGps(false);
        }
      },
      () => {
        setUpdatingGps(false);
        setError("Location permission denied. Enable GPS access to share your live position.");
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  }

  if (loading) {
    return (
      <div className="flex h-48 items-center justify-center rounded-[4px] border border-[var(--border-default)] bg-[var(--bg-canvas)] text-xs text-[var(--ink-muted)]">
        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
        Loading route &amp; distance...
      </div>
    );
  }

  if (error && !data) {
    return (
      <div className="rounded-[4px] border border-[#e4c3be] bg-[var(--danger-soft)] px-3 py-2.5 text-xs text-[var(--danger)]">
        {error}
      </div>
    );
  }

  if (!data) return null;

  const hasWorkerPos = data.worker_lat !== null && data.worker_lng !== null;
  const gmapsUrl = hasWorkerPos
    ? `https://www.google.com/maps/dir/?api=1&origin=${data.worker_lat},${data.worker_lng}&destination=${data.customer_lat},${data.customer_lng}`
    : `https://www.google.com/maps/search/?api=1&query=${data.customer_lat},${data.customer_lng}`;

  const displayDist =
    roadKm !== null
      ? roadKm < 0.1
        ? "Same area (< 0.1 km)"
        : `${roadKm.toFixed(1)} km`
      : data.direct_distance_km !== null
      ? `${data.direct_distance_km.toFixed(1)} km direct`
      : "Unavailable";

  return (
    <div className="mt-3 space-y-3 rounded-[4px] border border-[var(--border-default)] bg-[var(--bg-canvas)] p-3.5">
      {/* Distance & ETA summary strip */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3 text-xs">
          <span className="inline-flex items-center gap-1.5 font-semibold text-[var(--ink-primary)]">
            <Navigation className="h-3.5 w-3.5 text-[#1a73e8]" />
            {isRoadRoute ? `Road distance: ${displayDist}` : `Distance: ${displayDist}`}
          </span>
          {etaMin !== null && (
            <span className="rounded-full bg-[#e8f0fe] px-2.5 py-0.5 font-mono text-[11px] font-semibold text-[#174ea6]">
              {etaMin === 0 ? "Arrived" : `~${etaMin} min drive`}
            </span>
          )}
          <span className="text-[11px] text-[var(--ink-muted)]">
            <strong className="text-[#2f6b47]">W</strong> {data.professional_name} ·{" "}
            <strong className="text-[#9a3b2e]">C</strong> {data.customer_name}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {viewerRole === "professional" && (
            <Button size="sm" loading={updatingGps} onClick={pushWorkerLiveGps}>
              <MapPin className="h-3.5 w-3.5" />
              Update My Live GPS
            </Button>
          )}
          <Button size="sm" variant="secondary" onClick={fetchRoute}>
            <RefreshCw className="h-3.5 w-3.5" />
            Refresh
          </Button>
          <a
            href={gmapsUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 rounded-[4px] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs font-medium text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)]"
          >
            Google Maps
            <ExternalLink className="h-3 w-3" />
          </a>
        </div>
      </div>

      {statusMsg && <p className="text-[11px] font-medium text-[var(--success)]">{statusMsg}</p>}
      {error && <p className="text-[11px] text-[var(--danger)]">{error}</p>}
      {!hasWorkerPos && (
        <p className="text-[11px] text-[var(--earth)]">
          Worker has not shared a live GPS location yet. Only the job pin is shown.
        </p>
      )}

      <div className="h-72 overflow-hidden rounded-[4px] border border-[var(--border-default)]">
        <LiveRouteMapCanvas
          customerLat={data.customer_lat}
          customerLng={data.customer_lng}
          customerLabel={`Customer: ${data.customer_name} (${data.address_line1})`}
          workerLat={data.worker_lat}
          workerLng={data.worker_lng}
          workerLabel={`Worker: ${data.professional_name}`}
          routeCoords={routeCoords}
          isRoadRoute={isRoadRoute}
        />
      </div>

      <p className="text-[11px] text-[var(--ink-muted)]">
        {isRoadRoute
          ? "Highlighted blue path follows real roads (free OSRM routing). Auto-refreshes every 15s."
          : "Showing direct distance line (road routing activates when locations are separated or OSRM responds). Auto-refreshes every 15s."}{" "}
        · © OpenStreetMap contributors.
      </p>
    </div>
  );
}
