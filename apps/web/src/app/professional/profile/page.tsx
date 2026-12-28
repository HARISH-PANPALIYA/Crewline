"use client";

import { useEffect, useState } from "react";
import { Trash2 } from "lucide-react";
import {
  Badge,
  Button,
  ErrorBanner,
  Field,
  inputClass,
  LoadingState,
  Panel,
} from "@/design-system/components";
import { apiFetch, formatMoneyMinor } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import type { ProProfile, ServiceItem, SkillItem } from "@/lib/types";

export default function ProProfileEditorPage() {
  const { user } = useAuth();
  const [profile, setProfile] = useState<ProProfile | null>(null);
  const [catalogServices, setCatalogServices] = useState<ServiceItem[]>([]);
  const [catalogSkills, setCatalogSkills] = useState<SkillItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  const [displayName, setDisplayName] = useState("");
  const [headline, setHeadline] = useState("");
  const [bio, setBio] = useState("");
  const [yearsExp, setYearsExp] = useState("0");
  const [city, setCity] = useState("");
  const [country, setCountry] = useState("");
  const [lat, setLat] = useState("");
  const [lng, setLng] = useState("");
  const [accepting, setAccepting] = useState(true);

  const [addServiceId, setAddServiceId] = useState("");
  const [pricingModel, setPricingModel] = useState<"HOURLY" | "FIXED" | "QUOTE">("HOURLY");
  const [rateMajor, setRateMajor] = useState("50");
  const [currency, setCurrency] = useState("USD");

  const [addSkillId, setAddSkillId] = useState("");
  const [proficiency, setProficiency] = useState("INTERMEDIATE");

  async function load() {
    setLoading(true);
    try {
      const [svcs, sks] = await Promise.all([
        apiFetch<ServiceItem[]>("/services", { skipAuth: true }),
        apiFetch<SkillItem[]>("/services/skills", { skipAuth: true }),
      ]);
      setCatalogServices(svcs);
      setCatalogSkills(sks);
      if (svcs.length > 0 && !addServiceId) setAddServiceId(svcs[0].id);
      if (sks.length > 0 && !addSkillId) setAddSkillId(sks[0].id);
      try {
        const p = await apiFetch<ProProfile>("/professionals/me");
        setProfile(p);
        setDisplayName(p.display_name);
        setHeadline(p.headline);
        setBio(p.bio);
        setYearsExp(String(p.years_experience));
        setCity(p.city);
        setCountry(p.country_code);
        setLat(p.base_lat !== null ? String(p.base_lat) : "");
        setLng(p.base_lng !== null ? String(p.base_lng) : "");
        setAccepting(p.is_accepting_bookings);
      } catch {
        setDisplayName(user?.full_name || "");
      }
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function saveProfile(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setMsg(null);
    try {
      const p = await apiFetch<ProProfile>("/professionals/me", {
        method: "PUT",
        body: JSON.stringify({
          display_name: displayName,
          headline,
          bio,
          years_experience: Number(yearsExp),
          is_accepting_bookings: accepting,
          city,
          country_code: country.toUpperCase().slice(0, 2),
          base_lat: lat ? Number(lat) : null,
          base_lng: lng ? Number(lng) : null,
        }),
      });
      setProfile(p);
      setMsg("Professional profile saved.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save profile.");
    }
  }

  async function attachService(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    try {
      const p = await apiFetch<ProProfile>("/professionals/me/services", {
        method: "POST",
        body: JSON.stringify({
          service_id: addServiceId,
          pricing_model: pricingModel,
          base_rate_minor: pricingModel === "QUOTE" ? null : Math.round(Number(rateMajor) * 100),
          currency_code: currency.toUpperCase(),
        }),
      });
      setProfile(p);
      setMsg("Service added.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not add service.");
    }
  }

  async function attachSkill(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    try {
      const p = await apiFetch<ProProfile>("/professionals/me/skills", {
        method: "POST",
        body: JSON.stringify({
          skill_id: addSkillId,
          years_experience: Number(yearsExp),
          proficiency,
        }),
      });
      setProfile(p);
      setMsg("Skill added.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not add skill.");
    }
  }

  if (loading) return <LoadingState />;

  return (
    <div className="space-y-6">
      <h1 className="font-editorial text-3xl">Profile, Services & Skills</h1>
      {error && <ErrorBanner message={error} />}
      {msg && (
        <div className="rounded-[4px] border border-[#bdd9c7] bg-[var(--success-soft)] px-4 py-3 text-xs text-[var(--success)]">
          {msg}
        </div>
      )}

      <Panel title="Public Profile">
        <form onSubmit={saveProfile} className="space-y-4">
          <div className="grid gap-4 md:grid-cols-2">
            <Field label="Display Name">
              <input
                className={inputClass}
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                required
              />
            </Field>
            <Field label="Headline">
              <input
                className={inputClass}
                value={headline}
                onChange={(e) => setHeadline(e.target.value)}
                placeholder="e.g. Licensed residential electrician"
              />
            </Field>
            <Field label="City">
              <input className={inputClass} value={city} onChange={(e) => setCity(e.target.value)} />
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Country (ISO-2)">
                <input
                  className={inputClass}
                  maxLength={2}
                  value={country}
                  onChange={(e) => setCountry(e.target.value)}
                  placeholder="IN"
                />
              </Field>
              <Field label="Years Exp.">
                <input
                  type="number"
                  min={0}
                  max={80}
                  className={inputClass}
                  value={yearsExp}
                  onChange={(e) => setYearsExp(e.target.value)}
                />
              </Field>
            </div>
            <Field label="Base Latitude" hint="Never shown exactly to the public.">
              <input
                type="number"
                step="any"
                className={inputClass}
                value={lat}
                onChange={(e) => setLat(e.target.value)}
              />
            </Field>
            <Field label="Base Longitude">
              <input
                type="number"
                step="any"
                className={inputClass}
                value={lng}
                onChange={(e) => setLng(e.target.value)}
              />
            </Field>
          </div>
          <Field label="Bio">
            <textarea
              className={inputClass}
              rows={3}
              value={bio}
              onChange={(e) => setBio(e.target.value)}
            />
          </Field>
          <label className="flex items-center gap-2 text-xs text-[var(--ink-secondary)]">
            <input
              type="checkbox"
              checked={accepting}
              onChange={(e) => setAccepting(e.target.checked)}
            />
            Accepting new booking requests
          </label>
          <Button type="submit">Save Profile</Button>
        </form>
      </Panel>

      {profile && (
        <div className="grid gap-6 lg:grid-cols-2">
          <Panel title="Offered Services">
            <div className="divide-y divide-[var(--border-default)] mb-4">
              {profile.services.map((s) => (
                <div key={s.id} className="flex items-center justify-between py-2.5 text-xs">
                  <div>
                    <span className="font-medium">{s.service_name}</span>
                    <span className="ml-2 text-[var(--ink-muted)]">
                      {formatMoneyMinor(s.base_rate_minor, s.currency_code)} · {s.pricing_model}
                    </span>
                  </div>
                  <button
                    onClick={async () => {
                      await apiFetch(`/professionals/me/services/${s.service_id}`, {
                        method: "DELETE",
                      });
                      await load();
                    }}
                    className="text-[var(--danger)] cursor-pointer"
                    aria-label="Remove service"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
            {catalogServices.length > 0 && (
              <form onSubmit={attachService} className="space-y-3 border-t border-[var(--border-default)] pt-4">
                <Field label="Add catalog service">
                  <select
                    className={inputClass}
                    value={addServiceId}
                    onChange={(e) => setAddServiceId(e.target.value)}
                  >
                    {catalogServices.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </Field>
                <div className="grid grid-cols-3 gap-2">
                  <Field label="Model">
                    <select
                      className={inputClass}
                      value={pricingModel}
                      onChange={(e) =>
                        setPricingModel(e.target.value as "HOURLY" | "FIXED" | "QUOTE")
                      }
                    >
                      <option value="HOURLY">Hourly</option>
                      <option value="FIXED">Fixed</option>
                      <option value="QUOTE">Quote</option>
                    </select>
                  </Field>
                  <Field label="Rate">
                    <input
                      type="number"
                      step="0.01"
                      className={inputClass}
                      value={rateMajor}
                      onChange={(e) => setRateMajor(e.target.value)}
                      disabled={pricingModel === "QUOTE"}
                    />
                  </Field>
                  <Field label="Currency">
                    <input
                      className={inputClass}
                      maxLength={3}
                      value={currency}
                      onChange={(e) => setCurrency(e.target.value)}
                    />
                  </Field>
                </div>
                <Button type="submit" size="sm" variant="secondary">
                  Add service
                </Button>
              </form>
            )}
          </Panel>

          <Panel title="Skills">
            <div className="flex flex-wrap gap-2 mb-4">
              {profile.skills.map((sk) => (
                <span key={sk.skill_id} className="inline-flex items-center gap-1">
                  <Badge>
                    {sk.skill_name} · {sk.proficiency}
                  </Badge>
                  <button
                    onClick={async () => {
                      await apiFetch(`/professionals/me/skills/${sk.skill_id}`, {
                        method: "DELETE",
                      });
                      await load();
                    }}
                    className="text-[var(--danger)] cursor-pointer"
                    aria-label="Remove skill"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                </span>
              ))}
            </div>
            {catalogSkills.length > 0 && (
              <form onSubmit={attachSkill} className="space-y-3 border-t border-[var(--border-default)] pt-4">
                <Field label="Add skill">
                  <select
                    className={inputClass}
                    value={addSkillId}
                    onChange={(e) => setAddSkillId(e.target.value)}
                  >
                    {catalogSkills.map((sk) => (
                      <option key={sk.id} value={sk.id}>
                        {sk.name}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="Proficiency">
                  <select
                    className={inputClass}
                    value={proficiency}
                    onChange={(e) => setProficiency(e.target.value)}
                  >
                    <option value="BASIC">Basic</option>
                    <option value="INTERMEDIATE">Intermediate</option>
                    <option value="ADVANCED">Advanced</option>
                    <option value="EXPERT">Expert</option>
                  </select>
                </Field>
                <Button type="submit" size="sm" variant="secondary">
                  Add skill
                </Button>
              </form>
            )}
          </Panel>
        </div>
      )}
    </div>
  );
}
