"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { LogOut, Menu, X } from "lucide-react";
import { useState } from "react";
import { BRAND } from "@/config/brand";
import { useAuth } from "@/lib/auth-context";
import { Badge, Button, LoadingState } from "@/design-system/components";

export interface NavItem {
  href: string;
  label: string;
  icon: React.ReactNode;
}

export function PublicHeader() {
  const { user, logout } = useAuth();
  const router = useRouter();

  const dashboardHref = user?.roles.includes("admin")
    ? "/admin"
    : user?.roles.includes("professional")
    ? "/professional"
    : "/customer";

  return (
    <header className="sticky top-0 z-30 border-b border-[var(--border-default)] bg-[var(--bg-canvas)]/95 backdrop-blur-sm">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-6">
        <div className="flex items-center gap-10">
          <Link
            href="/"
            className="flex items-center gap-2 text-lg font-semibold tracking-tight text-[var(--ink-primary)]"
          >
            <span className="inline-block h-2.5 w-2.5 rounded-[2px] bg-[var(--accent)]" />
            <span className="font-editorial text-2xl font-normal">{BRAND.name}</span>
          </Link>
          <nav className="hidden md:flex items-center gap-6 text-sm text-[var(--ink-secondary)]">
            <Link href="/discover" className="hover:text-[var(--ink-primary)] transition-colors">
              Discover
            </Link>
            <Link href="/services" className="hover:text-[var(--ink-primary)] transition-colors">
              Services
            </Link>
            <Link href="/register?role=professional" className="hover:text-[var(--ink-primary)] transition-colors">
              For Professionals
            </Link>
          </nav>
        </div>

        <div className="flex items-center gap-3">
          {user ? (
            <>
              <Link href={dashboardHref}>
                <Button variant="secondary" size="sm">
                  Open Workspace
                </Button>
              </Link>
              <Button
                variant="ghost"
                size="sm"
                onClick={async () => {
                  await logout();
                  router.push("/");
                }}
              >
                <LogOut className="h-3.5 w-3.5" />
                Sign out
              </Button>
            </>
          ) : (
            <>
              <Link href="/login">
                <Button variant="ghost" size="sm">
                  Sign in
                </Button>
              </Link>
              <Link href="/register">
                <Button size="sm">Create account</Button>
              </Link>
            </>
          )}
        </div>
      </div>
    </header>
  );
}

export function RoleShell({
  roleRequired,
  workspaceLabel,
  navItems,
  children,
}: {
  roleRequired: "customer" | "professional" | "admin";
  workspaceLabel: string;
  navItems: NavItem[];
  children: React.ReactNode;
}) {
  const { user, loading, logout } = useAuth();
  const pathname = usePathname();
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[var(--bg-canvas)]">
        <LoadingState label="Verifying session..." />
      </div>
    );
  }

  if (!user) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center px-6 text-center">
        <h1 className="font-editorial text-3xl text-[var(--ink-primary)]">Sign in required</h1>
        <p className="mt-2 text-sm text-[var(--ink-muted)] max-w-sm">
          Please authenticate with your {roleRequired} account to access the {workspaceLabel}.
        </p>
        <div className="mt-6 flex gap-3">
          <Link href={`/login?next=${encodeURIComponent(pathname)}`}>
            <Button>Sign in</Button>
          </Link>
          <Link href="/">
            <Button variant="secondary">Return home</Button>
          </Link>
        </div>
      </div>
    );
  }

  if (!user.roles.includes(roleRequired) && !user.roles.includes("admin")) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center px-6 text-center">
        <Badge tone="danger">Access Restricted</Badge>
        <h1 className="mt-4 font-editorial text-3xl text-[var(--ink-primary)]">
          Permission required
        </h1>
        <p className="mt-2 text-sm text-[var(--ink-muted)] max-w-md">
          Your account ({user.roles.join(", ")}) does not have access to the {workspaceLabel}.
        </p>
        <Link href="/" className="mt-6">
          <Button variant="secondary">Back to {BRAND.name}</Button>
        </Link>
      </div>
    );
  }

  const navContent = (
    <nav className="flex flex-col gap-1 p-3">
      {navItems.map((item) => {
        const active =
          item.href === `/${roleRequired}`
            ? pathname === item.href
            : pathname.startsWith(item.href);
        return (
          <Link
            key={item.href}
            href={item.href}
            onClick={() => setMobileOpen(false)}
            className={`flex items-center gap-2.5 rounded-[4px] px-3 py-2 text-sm transition-colors ${
              active
                ? "bg-[var(--accent-soft)] text-[var(--accent)] font-medium"
                : "text-[var(--ink-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--ink-primary)]"
            }`}
          >
            <span className="h-4 w-4 shrink-0">{item.icon}</span>
            <span>{item.label}</span>
          </Link>
        );
      })}
    </nav>
  );

  return (
    <div className="min-h-screen flex bg-[var(--bg-canvas)]">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex w-60 shrink-0 flex-col border-r border-[var(--border-default)] bg-[var(--bg-surface)]">
        <div className="flex h-16 items-center justify-between border-b border-[var(--border-default)] px-5">
          <Link href="/" className="flex items-center gap-2">
            <span className="inline-block h-2.5 w-2.5 rounded-[2px] bg-[var(--accent)]" />
            <span className="font-editorial text-xl text-[var(--ink-primary)]">{BRAND.name}</span>
          </Link>
        </div>
        <div className="px-5 pt-4 pb-1">
          <span className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[var(--ink-muted)]">
            {workspaceLabel}
          </span>
        </div>
        <div className="flex-1 overflow-y-auto">{navContent}</div>
        <div className="border-t border-[var(--border-default)] p-4">
          <div className="truncate text-xs font-medium text-[var(--ink-primary)]">
            {user.full_name}
          </div>
          <div className="truncate text-[11px] text-[var(--ink-muted)]">{user.email}</div>
          <Button
            variant="secondary"
            size="sm"
            className="mt-3 w-full"
            onClick={async () => {
              await logout();
              router.push("/");
            }}
          >
            <LogOut className="h-3.5 w-3.5" />
            Sign out
          </Button>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div className="w-64 bg-[var(--bg-surface)] border-r border-[var(--border-default)] flex flex-col">
            <div className="flex h-14 items-center justify-between border-b border-[var(--border-default)] px-4">
              <span className="font-editorial text-lg">{BRAND.name}</span>
              <button onClick={() => setMobileOpen(false)} aria-label="Close navigation">
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto">{navContent}</div>
          </div>
          <div className="flex-1 bg-black/30" onClick={() => setMobileOpen(false)} />
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="flex lg:hidden h-14 items-center justify-between border-b border-[var(--border-default)] bg-[var(--bg-surface)] px-4">
          <button onClick={() => setMobileOpen(true)} aria-label="Open navigation">
            <Menu className="h-5 w-5" />
          </button>
          <span className="text-sm font-medium">{workspaceLabel}</span>
          <span className="w-5" />
        </header>
        <main className="flex-1 p-6 lg:p-8 max-w-6xl w-full mx-auto">{children}</main>
      </div>
    </div>
  );
}
