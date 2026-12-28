"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Badge,
  Button,
  ErrorBanner,
  Field,
  inputClass,
  Panel,
} from "@/design-system/components";
import { apiFetch, formatDateTime } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";

interface SessionItem {
  id: string;
  ip_address: string | null;
  user_agent: string | null;
  revoked_at: string | null;
  created_at: string;
  last_seen_at: string;
  is_current: boolean;
}

export function AccountSettingsPanel() {
  const { user, refreshUser, logout } = useAuth();
  const router = useRouter();
  const [fullName, setFullName] = useState(user?.full_name || "");
  const [phone, setPhone] = useState(user?.phone_e164 || "");
  const [sessions, setSessions] = useState<SessionItem[]>([]);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function loadSessions() {
    const s = await apiFetch<SessionItem[]>("/users/me/sessions");
    setSessions(s);
  }

  useEffect(() => {
    setFullName(user?.full_name || "");
    setPhone(user?.phone_e164 || "");
    loadSessions().catch(() => {});
  }, [user?.full_name, user?.phone_e164]);

  async function saveProfile(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setMsg(null);
    try {
      await apiFetch("/users/me", {
        method: "PATCH",
        body: JSON.stringify({ full_name: fullName, phone_e164: phone || null }),
      });
      await refreshUser();
      setMsg("Profile updated.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update profile.");
    }
  }

  async function updatePassword(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setMsg(null);
    try {
      await apiFetch("/auth/change-password", {
        method: "POST",
        body: JSON.stringify({ current_password: currentPassword, new_password: newPassword }),
      });
      setCurrentPassword("");
      setNewPassword("");
      setMsg("Password changed and other sessions revoked.");
      await loadSessions();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not change password.");
    }
  }

  async function revoke(id: string) {
    await apiFetch(`/users/me/sessions/${id}`, { method: "DELETE" });
    await loadSessions();
  }

  async function logoutAllDevices() {
    await apiFetch("/auth/logout-all", { method: "POST" });
    await logout();
    router.push("/login");
  }

  return (
    <div className="space-y-6">
      <h1 className="font-editorial text-3xl">Account & Sessions</h1>
      {error && <ErrorBanner message={error} />}
      {msg && (
        <div className="rounded-[4px] border border-[#bdd9c7] bg-[var(--success-soft)] px-4 py-3 text-xs text-[var(--success)]">
          {msg}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        <Panel title="Profile">
          <form onSubmit={saveProfile} className="space-y-4">
            <Field label="Full name">
              <input
                className={inputClass}
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                required
              />
            </Field>
            <Field label="Phone (E.164)">
              <input
                className={inputClass}
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
              />
            </Field>
            <Button type="submit" size="sm">
              Save profile
            </Button>
          </form>
        </Panel>

        <Panel title="Change Password">
          <form onSubmit={updatePassword} className="space-y-4">
            <Field label="Current password">
              <input
                type="password"
                className={inputClass}
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                required
              />
            </Field>
            <Field label="New password" hint="Min 10 chars, upper/lower/digit.">
              <input
                type="password"
                minLength={10}
                className={inputClass}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                required
              />
            </Field>
            <Button type="submit" size="sm">
              Update password
            </Button>
          </form>
        </Panel>
      </div>

      <Panel
        title="Active & Recent Sessions"
        actions={
          <Button variant="secondary" size="sm" onClick={logoutAllDevices}>
            Sign out all devices
          </Button>
        }
      >
        <div className="divide-y divide-[var(--border-default)]">
          {sessions.map((s) => (
            <div key={s.id} className="flex flex-wrap items-center justify-between gap-3 py-3 text-xs">
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-mono">{s.ip_address || "Local"}</span>
                  {s.is_current && <Badge tone="accent">Current</Badge>}
                  {s.revoked_at && <Badge tone="neutral">Revoked</Badge>}
                </div>
                <p className="text-[var(--ink-muted)] mt-0.5">
                  Last seen {formatDateTime(s.last_seen_at)}
                </p>
              </div>
              {!s.revoked_at && !s.is_current && (
                <Button variant="ghost" size="sm" onClick={() => revoke(s.id)}>
                  Revoke
                </Button>
              )}
            </div>
          ))}
        </div>
      </Panel>
    </div>
  );
}
