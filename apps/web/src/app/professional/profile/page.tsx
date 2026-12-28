"use client";

import { useEffect, useRef, useState } from "react";
import { CheckCircle2, Trash2, X } from "lucide-react";
import { LocationPicker, type SelectedLocation } from "@/components/LocationPicker";
import { WorkerActiveToggle } from "@/components/WorkerActiveToggle";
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
import type { Category, ProProfile, ServiceItem, SkillItem } from "@/lib/types";

export default function ProProfileEditorPage() {
  const { user } = useAuth();
  const [profile, setProfile] = useState<ProProfile | null>(null);
  const [catalogCategories, setCatalogCategories] = useState<Category[]>([]);
  const [catalogServices, setCatalogServices] = useState<ServiceItem[]>([]);
  const [catalogSkills, setCatalogSkills] = useState<SkillItem[]>([]);
  const [addCategoryId, setAddCategoryId] = useState("");
  const [loading, setLoading] = useState(true);
  const [savingProfile, setSavingProfile] = useState(false);
  const [savingService, setSavingService] = useState(false);
  const [savingSkill, setSavingSkill] = useState(false);
  const [profileSavedMsg, setProfileSavedMsg] = useState<string | null>(null);
  const [serviceSavedMsg, setServiceSavedMsg] = useState<string | null>(null);
  const [skillSavedMsg, setSkillSavedMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  function showToast(type: "success" | "error", text: string) {
    setToast({ type, text });
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setToast(null), 4500);
  }

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, []);

  const [displayName, setDisplayName] = useState("");
  const [headline, setHeadline] = useState("");
  const [bio, setBio] = useState("");
  const [yearsExp, setYearsExp] = useState("0");
  const [city, setCity] = useState("");
  const [country, setCountry] = useState("IN");
  const [baseLoc, setBaseLoc] = useState<SelectedLocation | null>(null);
  const [locDirty, setLocDirty] = useState(false);
  const [accepting, setAccepting] = useState(true);

  const [addServiceId, setAddServiceId] = useState("");
  const [serviceNotes, setServiceNotes] = useState("");
  const [pricingModel, setPricingModel] = useState<"HOURLY" | "FIXED" | "QUOTE">("HOURLY");
  const [rateMajor, setRateMajor] = useState("500");
  const [currency, setCurrency] = useState("INR");

  const [addSkillId, setAddSkillId] = useState("");
  const [proficiency, setProficiency] = useState("INTERMEDIATE");

  async function load() {
    setLoading(true);
    try {
      const [cats, svcs, sks] = await Promise.all([
        apiFetch<Category[]>("/services/categories", { skipAuth: true }),
        apiFetch<ServiceItem[]>("/services", { skipAuth: true }),
        apiFetch<SkillItem[]>("/services/skills", { skipAuth: true }),
      ]);
      setCatalogCategories(cats);
      setCatalogServices(svcs);
      setCatalogSkills(sks);
      if (cats.length > 0 && !addCategoryId) {
        setAddCategoryId(cats[0].id);
        const firstInCat = svcs.find((s) => s.category_id === cats[0].id);
        if (firstInCat && !addServiceId) setAddServiceId(firstInCat.id);
      } else if (svcs.length > 0 && !addServiceId) {
        setAddServiceId(svcs[0].id);
      }
      if (sks.length > 0 && !addSkillId) setAddSkillId(sks[0].id);
      try {
        const p = await apiFetch<ProProfile>("/professionals/me");
        setProfile(p);
        setDisplayName(p.display_name);
        setHeadline(p.headline);
        setBio(p.bio);
        setYearsExp(String(p.years_experience));
        setCity(p.city);
        setCountry(p.country_code || "IN");
        if (p.base_lat !== null && p.base_lng !== null) {
          setBaseLoc({ lat: p.base_lat, lng: p.base_lng, label: p.city || "Saved base area", city: p.city });
        }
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
    setProfileSavedMsg(null);
    setSavingProfile(true);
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
          base_lat: baseLoc ? baseLoc.lat : null,
          base_lng: baseLoc ? baseLoc.lng : null,
        }),
      });
      setProfile(p);
      setDisplayName(p.display_name);
      setHeadline(p.headline);
      setBio(p.bio);
      setYearsExp(String(p.years_experience));
      setCity(p.city);
      setCountry(p.country_code || "IN");
      setAccepting(p.is_accepting_bookings);
      setLocDirty(false);
      const timeLabel = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
      const text = `Profile saved at ${timeLabel}.`;
      setProfileSavedMsg(text);
      showToast("success", text);
    } catch (err) {
      const text = err instanceof Error ? err.message : "Could not save profile.";
      setError(text);
      showToast("error", text);
    } finally {
      setSavingProfile(false);
    }
  }

  async function attachService(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setServiceSavedMsg(null);
    setSavingService(true);
    try {
      const p = await apiFetch<ProProfile>("/professionals/me/services", {
        method: "POST",
        body: JSON.stringify({
          service_id: addServiceId,
          pricing_model: pricingModel,
          base_rate_minor: pricingModel === "QUOTE" ? null : Math.round(Number(rateMajor) * 100),
          currency_code: currency.toUpperCase(),
          notes: serviceNotes.trim(),
        }),
      });
      setProfile(p);
      setServiceNotes("");
      setServiceSavedMsg("Service added.");
      showToast("success", "Service added to your profile.");
    } catch (err) {
      const text = err instanceof Error ? err.message : "Could not add service.";
      setError(text);
      showToast("error", text);
    } finally {
      setSavingService(false);
    }
  }

  async function attachSkill(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSkillSavedMsg(null);
    setSavingSkill(true);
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
      setSkillSavedMsg("Skill added.");
      showToast("success", "Skill added to your profile.");
    } catch (err) {
      const text = err instanceof Error ? err.message : "Could not add skill.";
      setError(text);
      showToast("error", text);
    } finally {
      setSavingSkill(false);
    }
  }

  if (loading) return <LoadingState />;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-editorial text-3xl">Profile, Services & Skills</h1>
        {profile && (
          <WorkerActiveToggle
            isActive={accepting}
            onChanged={(updated) => {
              setProfile(updated);
              setAccepting(updated.is_accepting_bookings);
              showToast(
                "success",
                updated.is_accepting_bookings
                  ? "Status set to Active — visible to customers."
                  : "Status set to Inactive — hidden from customers."
              );
            }}
            onError={(text) => {
              setError(text);
              showToast("error", text);
            }}
          />
        )}
      </div>
      {error && <ErrorBanner message={error} />}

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
            <div className="md:col-span-2">
              <Field label="Current Base Location (GPS only — exact pin never shown publicly)">
                <LocationPicker
                  value={baseLoc}
                  onChange={(loc) => {
                    setBaseLoc(loc);
                    setLocDirty(true);
                    if (loc.city && !city) setCity(loc.city);
                  }}
                  showRadius={false}
                  currentLocationOnly
                  heightClass="h-48"
                />
                {locDirty && (
                  <p className="mt-1.5 text-xs font-medium text-[var(--earth)]">
                    New GPS location captured — click &ldquo;Save Profile&rdquo; below to apply it.
                  </p>
                )}
              </Field>
            </div>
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
          <div className="flex flex-wrap items-center gap-3 pt-1">
            <Button type="submit" loading={savingProfile}>
              {savingProfile ? "Saving..." : "Save Profile"}
            </Button>
            {profileSavedMsg && (
              <span
                role="status"
                aria-live="polite"
                className="inline-flex items-center gap-1.5 rounded-[4px] border border-[#bdd9c7] bg-[var(--success-soft)] px-3 py-1.5 text-xs font-medium text-[var(--success)]"
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                {profileSavedMsg}
              </span>
            )}
          </div>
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
                      try {
                        await apiFetch(`/professionals/me/services/${s.service_id}`, {
                          method: "DELETE",
                        });
                        showToast("success", `Removed ${s.service_name}.`);
                        await load();
                      } catch (err) {
                        const text =
                          err instanceof Error ? err.message : "Could not remove service.";
                        setError(text);
                        showToast("error", text);
                      }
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
                <Field label="Broad trade domain">
                  <select
                    className={inputClass}
                    value={addCategoryId}
                    onChange={(e) => {
                      const nextCat = e.target.value;
                      setAddCategoryId(nextCat);
                      const first = catalogServices.find((s) => !nextCat || s.category_id === nextCat);
                      if (first) setAddServiceId(first.id);
                    }}
                  >
                    <option value="">All domains</option>
                    {catalogCategories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="Sub-task you can repair / perform">
                  <select
                    className={inputClass}
                    value={addServiceId}
                    onChange={(e) => setAddServiceId(e.target.value)}
                  >
                    {catalogServices
                      .filter((s) => !addCategoryId || s.category_id === addCategoryId)
                      .map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name}
                        </option>
                      ))}
                  </select>
                </Field>
                <Field
                  label="Specific repairs / keywords (optional)"
                  hint="Helps customers find you when they type a custom query (e.g. 'MCB tripping, inverter fan, geyser coil')."
                >
                  <input
                    className={inputClass}
                    value={serviceNotes}
                    onChange={(e) => setServiceNotes(e.target.value)}
                    placeholder="e.g. Split AC gas refill, copper piping, fan capacitor..."
                  />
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
                  <Field label="Rate (₹)">
                    <input
                      type="number"
                      step="1"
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
                      onChange={(e) => setCurrency(e.target.value.toUpperCase())}
                    />
                  </Field>
                </div>
                <div className="flex flex-wrap items-center gap-2.5">
                  <Button type="submit" size="sm" variant="secondary" loading={savingService}>
                    Add service
                  </Button>
                  {serviceSavedMsg && (
                    <span
                      role="status"
                      className="inline-flex items-center gap-1 text-xs font-medium text-[var(--success)]"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      {serviceSavedMsg}
                    </span>
                  )}
                </div>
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
                      try {
                        await apiFetch(`/professionals/me/skills/${sk.skill_id}`, {
                          method: "DELETE",
                        });
                        showToast("success", `Removed ${sk.skill_name}.`);
                        await load();
                      } catch (err) {
                        const text =
                          err instanceof Error ? err.message : "Could not remove skill.";
                        setError(text);
                        showToast("error", text);
                      }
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
                <div className="flex flex-wrap items-center gap-2.5">
                  <Button type="submit" size="sm" variant="secondary" loading={savingSkill}>
                    Add skill
                  </Button>
                  {skillSavedMsg && (
                    <span
                      role="status"
                      className="inline-flex items-center gap-1 text-xs font-medium text-[var(--success)]"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      {skillSavedMsg}
                    </span>
                  )}
                </div>
              </form>
            )}
          </Panel>
        </div>
      )}

      {toast && (
        <div
          role="status"
          aria-live="polite"
          className={`fixed bottom-5 right-5 z-50 flex items-center gap-2.5 rounded-[4px] border px-4 py-3 text-xs font-medium shadow-lg ${
            toast.type === "success"
              ? "border-[#bdd9c7] bg-[var(--success-soft)] text-[var(--success)]"
              : "border-[#e4c3be] bg-[var(--danger-soft)] text-[var(--danger)]"
          }`}
        >
          {toast.type === "success" && <CheckCircle2 className="h-4 w-4 shrink-0" />}
          <span>{toast.text}</span>
          <button
            type="button"
            onClick={() => setToast(null)}
            className="ml-1 opacity-70 hover:opacity-100 cursor-pointer"
            aria-label="Dismiss notification"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}
    </div>
  );
}
