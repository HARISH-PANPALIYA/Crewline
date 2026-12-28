"use client";

import { useEffect, useState } from "react";
import { Trash2 } from "lucide-react";
import { LocationPicker, type SelectedLocation } from "@/components/LocationPicker";
import {
  Button,
  EmptyState,
  ErrorBanner,
  Field,
  inputClass,
  Panel,
} from "@/design-system/components";
import { apiFetch } from "@/lib/api";

interface ServiceAreaItem {
  id: string;
  label: string;
  area_type: string;
  center_lat: number | null;
  center_lng: number | null;
  radius_meters: number | null;
}

interface RuleItem {
  id: string;
  day_of_week: number;
  start_time: string;
  end_time: string;
  timezone: string;
}

interface ExceptionItem {
  id: string;
  starts_at: string;
  ends_at: string;
  exception_type: "UNAVAILABLE" | "EXTRA_AVAILABLE";
  reason: string | null;
}

const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

export default function CoveragePage() {
  const [areas, setAreas] = useState<ServiceAreaItem[]>([]);
  const [rules, setRules] = useState<RuleItem[]>([]);
  const [exceptions, setExceptions] = useState<ExceptionItem[]>([]);
  const [error, setError] = useState<string | null>(null);

  const [label, setLabel] = useState("Primary Service Zone");
  const [zoneLoc, setZoneLoc] = useState<SelectedLocation | null>(null);
  const [radiusKm, setRadiusKm] = useState(15);

  const [dow, setDow] = useState("0");
  const [startTime, setStartTime] = useState("09:00");
  const [endTime, setEndTime] = useState("18:00");
  const [tz, setTz] = useState("UTC");

  const [excStart, setExcStart] = useState("");
  const [excEnd, setExcEnd] = useState("");
  const [excType, setExcType] = useState<"UNAVAILABLE" | "EXTRA_AVAILABLE">("UNAVAILABLE");
  const [excReason, setExcReason] = useState("");

  async function load() {
    setError(null);
    try {
      const [a, r, ex] = await Promise.all([
        apiFetch<ServiceAreaItem[]>("/locations/service-areas"),
        apiFetch<RuleItem[]>("/availability/rules"),
        apiFetch<ExceptionItem[]>("/availability/exceptions"),
      ]);
      setAreas(a);
      setRules(r);
      setExceptions(ex);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Create your professional profile first.");
    }
  }

  async function addException(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    try {
      await apiFetch("/availability/exceptions", {
        method: "POST",
        body: JSON.stringify({
          starts_at: new Date(excStart).toISOString(),
          ends_at: new Date(excEnd).toISOString(),
          exception_type: excType,
          reason: excReason || null,
        }),
      });
      setExcReason("");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to add schedule exception.");
    }
  }

  useEffect(() => {
    load();
  }, []);

  async function addArea(e: React.FormEvent) {
    e.preventDefault();
    if (!zoneLoc) {
      setError("Pick your service area center using current location or the map.");
      return;
    }
    setError(null);
    try {
      await apiFetch("/locations/service-areas", {
        method: "POST",
        body: JSON.stringify({
          label,
          area_type: "RADIUS",
          center_lat: zoneLoc.lat,
          center_lng: zoneLoc.lng,
          radius_meters: Math.round(radiusKm * 1000),
        }),
      });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to add service area.");
    }
  }

  async function addRule(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    try {
      await apiFetch("/availability/rules", {
        method: "POST",
        body: JSON.stringify({
          day_of_week: Number(dow),
          start_time: `${startTime}:00`,
          end_time: `${endTime}:00`,
          timezone: tz,
        }),
      });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to add availability rule.");
    }
  }

  return (
    <div className="space-y-6">
      <div className="border-b border-[var(--border-default)] pb-4"><p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--accent)]">Professional Console</p><h1 className="mt-1 font-editorial text-3xl">Service Areas &amp; Availability</h1></div>
      {error && <ErrorBanner message={error} />}

      <div className="grid gap-6 lg:grid-cols-2">
        <Panel title="PostGIS Service Areas">
          {areas.length === 0 ? (
            <EmptyState
              title="No coverage zones configured"
              description="Add a radius zone so customers inside your coverage area can discover you."
            />
          ) : (
            <div className="divide-y divide-[var(--border-default)] mb-4">
              {areas.map((a) => (
                <div key={a.id} className="flex items-center justify-between py-2.5 text-xs">
                  <div>
                    <div className="font-medium">{a.label}</div>
                    <div className="text-[var(--ink-muted)] font-mono">
                      {a.area_type} ·{" "}
                      {a.radius_meters ? `${(a.radius_meters / 1000).toFixed(1)} km radius` : "Polygon"}
                    </div>
                  </div>
                  <button
                    onClick={async () => {
                      await apiFetch(`/locations/service-areas/${a.id}`, { method: "DELETE" });
                      await load();
                    }}
                    className="text-[var(--danger)] cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}

          <form onSubmit={addArea} className="space-y-3 border-t border-[var(--border-default)] pt-4 mt-4">
            <Field label="Zone label">
              <input className={inputClass} value={label} onChange={(e) => setLabel(e.target.value)} required />
            </Field>
            <LocationPicker
              value={zoneLoc}
              onChange={(loc) => {
                setZoneLoc(loc);
                if (loc.city && label === "Primary Service Zone") setLabel(`${loc.city} Zone`);
              }}
              radiusKm={radiusKm}
              onRadiusChange={setRadiusKm}
              showRadius
              currentLocationOnly
              heightClass="h-52"
            />
            <Button type="submit" size="sm">
              Add service area
            </Button>
          </form>
        </Panel>

        <Panel title="Weekly Availability">
          {rules.length === 0 ? (
            <EmptyState
              title="No schedule rules yet"
              description="Define recurring weekly hours so the matching engine respects your schedule."
            />
          ) : (
            <div className="divide-y divide-[var(--border-default)] mb-4">
              {rules.map((r) => (
                <div key={r.id} className="flex items-center justify-between py-2.5 text-xs">
                  <span>
                    <strong>{DAYS[r.day_of_week]}</strong> · {r.start_time.slice(0, 5)}–
                    {r.end_time.slice(0, 5)} ({r.timezone})
                  </span>
                  <button
                    onClick={async () => {
                      await apiFetch(`/availability/rules/${r.id}`, { method: "DELETE" });
                      await load();
                    }}
                    className="text-[var(--danger)] cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}

          <form onSubmit={addRule} className="space-y-3 border-t border-[var(--border-default)] pt-4 mt-4">
            <div className="grid grid-cols-2 gap-2">
              <Field label="Day">
                <select className={inputClass} value={dow} onChange={(e) => setDow(e.target.value)}>
                  {DAYS.map((d, idx) => (
                    <option key={d} value={idx}>
                      {d}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Timezone (IANA)">
                <input className={inputClass} value={tz} onChange={(e) => setTz(e.target.value)} required />
              </Field>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <Field label="Start">
                <input type="time" className={inputClass} value={startTime} onChange={(e) => setStartTime(e.target.value)} required />
              </Field>
              <Field label="End">
                <input type="time" className={inputClass} value={endTime} onChange={(e) => setEndTime(e.target.value)} required />
              </Field>
            </div>
            <Button type="submit" size="sm">
              Add hours
            </Button>
          </form>
        </Panel>
      </div>

      <Panel title="Schedule Exceptions & Time Off">
        {exceptions.length === 0 ? (
          <EmptyState
            title="No schedule exceptions"
            description="Block vacation dates or add extra availability windows overriding your weekly rules."
          />
        ) : (
          <div className="divide-y divide-[var(--border-default)] mb-4">
            {exceptions.map((ex) => (
              <div key={ex.id} className="flex items-center justify-between py-2.5 text-xs">
                <div>
                  <span className="font-mono font-medium">{ex.exception_type}</span>
                  <span className="ml-2 text-[var(--ink-secondary)]">
                    {new Date(ex.starts_at).toLocaleString()} → {new Date(ex.ends_at).toLocaleString()}
                  </span>
                  {ex.reason && <span className="ml-2 text-[var(--ink-muted)]">({ex.reason})</span>}
                </div>
                <button
                  onClick={async () => {
                    await apiFetch(`/availability/exceptions/${ex.id}`, { method: "DELETE" });
                    await load();
                  }}
                  className="text-[var(--danger)] cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}
        <form onSubmit={addException} className="grid gap-3 md:grid-cols-4 items-end border-t border-[var(--border-default)] pt-4 mt-4">
          <Field label="Start">
            <input type="datetime-local" className={inputClass} value={excStart} onChange={(e) => setExcStart(e.target.value)} required />
          </Field>
          <Field label="End">
            <input type="datetime-local" className={inputClass} value={excEnd} onChange={(e) => setExcEnd(e.target.value)} required />
          </Field>
          <Field label="Type">
            <select className={inputClass} value={excType} onChange={(e) => setExcType(e.target.value as "UNAVAILABLE" | "EXTRA_AVAILABLE")}>
              <option value="UNAVAILABLE">Unavailable</option>
              <option value="EXTRA_AVAILABLE">Extra Available</option>
            </select>
          </Field>
          <Field label="Reason (optional)">
            <input className={inputClass} value={excReason} onChange={(e) => setExcReason(e.target.value)} placeholder="Holiday / Maintenance" />
          </Field>
          <div className="md:col-span-4">
            <Button type="submit" size="sm" variant="secondary">Add exception</Button>
          </div>
        </form>
      </Panel>
    </div>
  );
}
