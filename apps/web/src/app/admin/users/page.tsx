"use client";

import { useEffect, useState } from "react";
import {
  Badge,
  Button,
  EmptyState,
  ErrorBanner,
  inputClass,
  LoadingState,
  Panel,
  statusTone,
} from "@/design-system/components";
import { apiFetch, formatDateTime } from "@/lib/api";
import type { PageResponse, UserSummary } from "@/lib/types";

export default function AdminUsersPage() {
  const [users, setUsers] = useState<UserSummary[]>([]);
  const [q, setQ] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  async function load(search = q) {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({ page_size: "50" });
      if (search.trim()) params.set("q", search.trim());
      const res = await apiFetch<PageResponse<UserSummary>>(`/admin/users?${params.toString()}`);
      setUsers(res.items);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load users.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load("");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function toggleStatus(u: UserSummary) {
    const next = u.status === "SUSPENDED" ? "ACTIVE" : "SUSPENDED";
    try {
      await apiFetch(`/admin/users/${u.id}/status`, {
        method: "PATCH",
        body: JSON.stringify({
          status: next,
          reason: next === "SUSPENDED" ? "Suspended by administrator" : "Restored by administrator",
        }),
      });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Status update failed.");
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="border-b border-[var(--border-default)] pb-4"><p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--teal)]">Administration</p><h1 className="mt-1 font-editorial text-3xl">Users</h1></div>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            load(q);
          }}
          className="flex gap-2"
        >
          <input
            className={`${inputClass} w-64`}
            placeholder="Search email or name..."
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
          <Button type="submit" size="sm" variant="secondary">
            Search
          </Button>
        </form>
      </div>

      {error && <ErrorBanner message={error} onRetry={() => load()} />}

      <Panel>
        {loading ? (
          <LoadingState />
        ) : users.length === 0 ? (
          <EmptyState title="No users found" description="Try another search query." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[var(--border-default)] text-[11px] uppercase tracking-wider text-[var(--ink-muted)]">
                <tr>
                  <th className="pb-2.5 pr-4">User</th>
                  <th className="pb-2.5 pr-4">Roles</th>
                  <th className="pb-2.5 pr-4">Status</th>
                  <th className="pb-2.5 pr-4">Created</th>
                  <th className="pb-2.5 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-default)]">
                {users.map((u) => (
                  <tr key={u.id}>
                    <td className="py-3 pr-4">
                      <div className="font-medium text-[var(--ink-primary)]">{u.full_name}</div>
                      <div className="text-[var(--ink-muted)]">{u.email}</div>
                    </td>
                    <td className="py-3 pr-4 font-mono">{u.roles.join(", ")}</td>
                    <td className="py-3 pr-4">
                      <Badge tone={statusTone(u.status)}>{u.status}</Badge>
                    </td>
                    <td className="py-3 pr-4 text-[var(--ink-muted)]">
                      {formatDateTime(u.created_at)}
                    </td>
                    <td className="py-3 text-right">
                      {!u.roles.includes("admin") && (
                        <Button
                          size="sm"
                          variant={u.status === "SUSPENDED" ? "secondary" : "ghost"}
                          onClick={() => toggleStatus(u)}
                        >
                          {u.status === "SUSPENDED" ? "Restore" : "Suspend"}
                        </Button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
    </div>
  );
}
