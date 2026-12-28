"use client";

import { useEffect, useState } from "react";
import {
  Badge,
  Button,
  ErrorBanner,
  Field,
  inputClass,
  Panel,
} from "@/design-system/components";
import { apiFetch } from "@/lib/api";
import type { Category, ServiceItem, SkillItem } from "@/lib/types";

export default function AdminCatalogPage() {
  const [categories, setCategories] = useState<Category[]>([]);
  const [services, setServices] = useState<ServiceItem[]>([]);
  const [skills, setSkills] = useState<SkillItem[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  const [catSlug, setCatSlug] = useState("");
  const [catName, setCatName] = useState("");
  const [catDesc, setCatDesc] = useState("");

  const [svcCatId, setSvcCatId] = useState("");
  const [svcSlug, setSvcSlug] = useState("");
  const [svcName, setSvcName] = useState("");
  const [svcReqVer, setSvcReqVer] = useState(true);

  const [skillSlug, setSkillSlug] = useState("");
  const [skillName, setSkillName] = useState("");

  async function load() {
    const [c, s, sk] = await Promise.all([
      apiFetch<Category[]>("/services/categories?include_inactive=true", { skipAuth: true }),
      apiFetch<ServiceItem[]>("/services?include_inactive=true", { skipAuth: true }),
      apiFetch<SkillItem[]>("/services/skills", { skipAuth: true }),
    ]);
    setCategories(c);
    setServices(s);
    setSkills(sk);
    if (c.length > 0 && !svcCatId) setSvcCatId(c[0].id);
  }

  useEffect(() => {
    load().catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function createCategory(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setMsg(null);
    try {
      await apiFetch("/services/categories", {
        method: "POST",
        body: JSON.stringify({ slug: catSlug, name: catName, description: catDesc }),
      });
      setCatSlug("");
      setCatName("");
      setCatDesc("");
      setMsg("Category created.");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create category.");
    }
  }

  async function createService(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setMsg(null);
    try {
      await apiFetch("/services", {
        method: "POST",
        body: JSON.stringify({
          category_id: svcCatId,
          slug: svcSlug,
          name: svcName,
          requires_verification: svcReqVer,
        }),
      });
      setSvcSlug("");
      setSvcName("");
      setMsg("Service created.");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create service.");
    }
  }

  async function createSkill(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setMsg(null);
    try {
      await apiFetch("/services/skills", {
        method: "POST",
        body: JSON.stringify({ slug: skillSlug, name: skillName, category_id: svcCatId || null }),
      });
      setSkillSlug("");
      setSkillName("");
      setMsg("Skill created.");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create skill.");
    }
  }

  return (
    <div className="space-y-6">
      <div className="border-b border-[var(--border-default)] pb-4"><p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--teal)]">Administration</p><h1 className="mt-1 font-editorial text-3xl">Service Catalog</h1></div>
      {error && <ErrorBanner message={error} />}
      {msg && (
        <div className="rounded-[4px] border border-[#bdd9c7] bg-[var(--success-soft)] px-4 py-3 text-xs text-[var(--success)]">
          {msg}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        <Panel title="New Category">
          <form onSubmit={createCategory} className="space-y-3">
            <Field label="Name">
              <input className={inputClass} value={catName} onChange={(e) => setCatName(e.target.value)} required />
            </Field>
            <Field label="Slug" hint="lowercase-with-hyphens">
              <input className={inputClass} value={catSlug} onChange={(e) => setCatSlug(e.target.value)} required />
            </Field>
            <Field label="Description">
              <input className={inputClass} value={catDesc} onChange={(e) => setCatDesc(e.target.value)} />
            </Field>
            <Button type="submit" size="sm">Create category</Button>
          </form>
        </Panel>

        <Panel title="New Service">
          <form onSubmit={createService} className="space-y-3">
            <Field label="Category">
              <select className={inputClass} value={svcCatId} onChange={(e) => setSvcCatId(e.target.value)} required>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
            </Field>
            <Field label="Name">
              <input className={inputClass} value={svcName} onChange={(e) => setSvcName(e.target.value)} required />
            </Field>
            <Field label="Slug">
              <input className={inputClass} value={svcSlug} onChange={(e) => setSvcSlug(e.target.value)} required />
            </Field>
            <label className="flex items-center gap-2 text-xs">
              <input type="checkbox" checked={svcReqVer} onChange={(e) => setSvcReqVer(e.target.checked)} />
              Requires verified professional
            </label>
            <Button type="submit" size="sm" disabled={!categories.length}>Create service</Button>
          </form>
        </Panel>

        <Panel title="New Skill">
          <form onSubmit={createSkill} className="space-y-3">
            <Field label="Name">
              <input className={inputClass} value={skillName} onChange={(e) => setSkillName(e.target.value)} required />
            </Field>
            <Field label="Slug">
              <input className={inputClass} value={skillSlug} onChange={(e) => setSkillSlug(e.target.value)} required />
            </Field>
            <Button type="submit" size="sm">Create skill</Button>
          </form>
        </Panel>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Panel title={`Published Services (${services.length})`}>
          <div className="divide-y divide-[var(--border-default)] text-xs">
            {services.length === 0 ? (
              <p className="text-[var(--ink-muted)]">No services created yet.</p>
            ) : (
              services.map((s) => (
                <div key={s.id} className="flex items-center justify-between py-2.5">
                  <div>
                    <span className="font-medium">{s.name}</span>
                    <span className="ml-2 text-[var(--ink-muted)]">{s.category_name}</span>
                  </div>
                  {s.requires_verification && <Badge tone="accent">Verified req.</Badge>}
                </div>
              ))
            )}
          </div>
        </Panel>
        <Panel title={`Skills (${skills.length})`}>
          <div className="flex flex-wrap gap-2">
            {skills.length === 0 ? (
              <p className="text-xs text-[var(--ink-muted)]">No skills created yet.</p>
            ) : (
              skills.map((sk) => <Badge key={sk.id}>{sk.name}</Badge>)
            )}
          </div>
        </Panel>
      </div>
    </div>
  );
}
