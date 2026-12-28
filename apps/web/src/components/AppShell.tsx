"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { LogOut, Menu, X } from "lucide-react";
import { useState } from "react";
import { BRAND } from "@/config/brand";
import { BrandMark } from "@/components/PublicFooter";
import { useAuth } from "@/lib/auth-context";
import { Badge, Button, LoadingState } from "@/design-system/components";

export interface NavItem {
  href: string;
  label: string;
  icon: React.ReactNode;
}

export function PublicHeader() {
  const { user, logout } = useAuth();
  const pathname = usePathname();
  const router = useRouter();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const dashboardHref = user?.roles.includes("admin")
    ? "/admin"
    : user?.roles.includes("professional")
    ? "/professional"
    : "/customer";

  const navLinks = [
    { href: "/discover", label: "Discover" },
    { href: "/services", label: "Services" },
    { href: "/register?role=professional", label: "For Professionals" },
  ];

  return (
    <header className="sticky top-0 z-40 border-b border-[var(--border-default)]/90 bg-[var(--bg-canvas)]/92 backdrop-blur-md">
      <div className="mx-auto flex h-[68px] max-w-7xl items-center justify-between px-5 sm:px-6 lg:px-8">
        <div className="flex items-center gap-10">
          <Link
            href="/"
            className="group flex items-center gap-2.5 text-lg font-semibold tracking-tight text-[var(--ink-primary)]"
          >
            <BrandMark />
            <span className="font-editorial text-[26px] leading-none font-normal group-hover:text-[var(--accent)] transition-colors">
              {BRAND.name}
            </span>
          </Link>
          <nav className="hidden md:flex items-center gap-1 text-[13.5px]" aria-label="Main">
            {navLinks.map((lnk) => {
              const active = pathname === lnk.href.split("?")[0];
              return (
                <Link
                  key={lnk.href}
                  href={lnk.href}
                  className={`rounded-[6px] px-3.5 py-1.5 transition-all duration-150 ${
                    active
                      ? "bg-[var(--accent-soft)] text-[var(--accent)] font-medium"
                      : "text-[var(--ink-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--ink-primary)]"
                  }`}
                >
                  {lnk.label}
                </Link>
              );
            })}
          </nav>
        </div>

        <div className="hidden sm:flex items-center gap-2.5">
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

        {/* Mobile menu trigger */}
        <button
          type="button"
          className="inline-flex sm:hidden items-center justify-center rounded-[6px] border border-[var(--border-default)] bg-[var(--bg-surface)] p-2 text-[var(--ink-primary)] cursor-pointer"
          onClick={() => setMobileMenuOpen((v) => !v)}
          aria-label={mobileMenuOpen ? "Close menu" : "Open menu"}
          aria-expanded={mobileMenuOpen}
        >
          {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </div>

      {/* Mobile Dropdown Navigation */}
      {mobileMenuOpen && (
        <div className="sm:hidden border-t border-[var(--border-default)] bg-[var(--bg-surface)] px-5 py-4 shadow-[var(--shadow-md)] space-y-3">
          <nav className="flex flex-col gap-1" aria-label="Mobile">
            {navLinks.map((lnk) => {
              const active = pathname === lnk.href.split("?")[0];
              return (
                <Link
                  key={lnk.href}
                  href={lnk.href}
                  onClick={() => setMobileMenuOpen(false)}
                  className={`rounded-[6px] px-3 py-2.5 text-sm font-medium ${
                    active
                      ? "bg-[var(--accent-soft)] text-[var(--accent)]"
                      : "text-[var(--ink-secondary)] hover:bg-[var(--bg-subtle)]"
                  }`}
                >
                  {lnk.label}
                </Link>
              );
            })}
          </nav>
          <div className="flex flex-col gap-2 border-t border-[var(--border-default)] pt-3">
            {user ? (
              <>
                <Link href={dashboardHref} onClick={() => setMobileMenuOpen(false)}>
                  <Button variant="secondary" className="w-full">
                    Open Workspace
                  </Button>
                </Link>
                <Button
                  variant="ghost"
                  className="w-full"
                  onClick={async () => {
                    setMobileMenuOpen(false);
                    await logout();
                    router.push("/");
                  }}
                >
                  <LogOut className="h-4 w-4" />
                  Sign out
                </Button>
              </>
            ) : (
              <>
                <Link href="/login" onClick={() => setMobileMenuOpen(false)}>
                  <Button variant="secondary" className="w-full">
                    Sign in
                  </Button>
                </Link>
                <Link href="/register" onClick={() => setMobileMenuOpen(false)}>
                  <Button className="w-full">Create account</Button>
                </Link>
              </>
            )}
          </div>
        </div>
      )}
    </header>
  );
}

const ROLE_THEMES = {
  customer: {
    pill: "bg-[var(--earth-soft)] text-[var(--earth)] border-[var(--earth-border)]",
    bar: "bg-[var(--earth)]",
    activeBg: "bg-[var(--earth-soft)] text-[var(--earth)]",
  },
  professional: {
    pill: "bg-[var(--accent-soft)] text-[var(--accent)] border-[var(--accent-border)]",
    bar: "bg-[var(--accent)]",
    activeBg: "bg-[var(--accent-soft)] text-[var(--accent)]",
  },
  admin: {
    pill: "bg-[var(--teal-soft)] text-[var(--teal)] border-[var(--teal-border)]",
    bar: "bg-[var(--teal)]",
    activeBg: "bg-[var(--teal-soft)] text-[var(--teal)]",
  },
} as const;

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

  const theme = ROLE_THEMES[roleRequired];

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[var(--bg-canvas)]">
        <LoadingState label="Verifying session..." />
      </div>
    );
  }

  if (!user) {
    return (
      <div className="min-h-screen bg-editorial-paper flex flex-col items-center justify-center px-6 text-center">
        <BrandMark />
        <h1 className="mt-5 font-editorial text-3xl text-[var(--ink-primary)]">Sign in required</h1>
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
      <div className="min-h-screen bg-editorial-paper flex flex-col items-center justify-center px-6 text-center">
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

  const initials = (user.full_name || user.email || "U")
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || "")
    .join("");

  const navContent = (
    <nav className="flex flex-col gap-1 p-3" aria-label={workspaceLabel}>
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
            className={`relative flex items-center gap-2.5 rounded-[6px] px-3 py-2 text-[13.5px] transition-all duration-150 ${
              active
                ? `${theme.activeBg} font-medium shadow-[var(--shadow-xs)]`
                : "text-[var(--ink-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--ink-primary)]"
            }`}
          >
            {active && (
              <span
                className={`absolute left-0 top-1.5 bottom-1.5 w-[3px] rounded-full ${theme.bar}`}
              />
            )}
            <span className="h-4 w-4 shrink-0">{item.icon}</span>
            <span className="truncate">{item.label}</span>
          </Link>
        );
      })}
    </nav>
  );

  return (
    <div className="min-h-screen flex bg-[var(--bg-canvas)]">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex w-64 shrink-0 flex-col border-r border-[var(--border-default)] bg-[var(--bg-surface)] shadow-[var(--shadow-xs)]">
        <div className={`h-[3px] w-full ${theme.bar}`} />
        <div className="flex h-16 items-center justify-between border-b border-[var(--border-default)] px-5">
          <Link href="/" className="flex items-center gap-2.5">
            <BrandMark />
            <span className="font-editorial text-xl text-[var(--ink-primary)]">{BRAND.name}</span>
          </Link>
        </div>
        <div className="px-4 pt-4 pb-1">
          <span
            className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-[0.12em] ${theme.pill}`}
          >
            {workspaceLabel}
          </span>
        </div>
        <div className="flex-1 overflow-y-auto">{navContent}</div>
        <div className="border-t border-[var(--border-default)] bg-[var(--bg-elevated)]/70 p-4">
          <div className="flex items-center gap-2.5">
            <span
              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-semibold text-white ${theme.bar}`}
            >
              {initials}
            </span>
            <div className="min-w-0">
              <div className="truncate text-xs font-semibold text-[var(--ink-primary)]">
                {user.full_name}
              </div>
              <div className="truncate text-[11px] text-[var(--ink-muted)]">{user.email}</div>
            </div>
          </div>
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
          <div className="w-72 bg-[var(--bg-surface)] border-r border-[var(--border-default)] flex flex-col shadow-xl">
            <div className={`h-[3px] w-full ${theme.bar}`} />
            <div className="flex h-14 items-center justify-between border-b border-[var(--border-default)] px-4">
              <span className="flex items-center gap-2 font-editorial text-lg">
                <BrandMark />
                {BRAND.name}
              </span>
              <button
                onClick={() => setMobileOpen(false)}
                aria-label="Close navigation"
                className="p-1 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto">{navContent}</div>
            <div className="border-t border-[var(--border-default)] p-4">
              <div className="truncate text-xs font-semibold">{user.full_name}</div>
              <div className="truncate text-[11px] text-[var(--ink-muted)]">{user.email}</div>
              <Button
                variant="secondary"
                size="sm"
                className="mt-3 w-full"
                onClick={async () => {
                  setMobileOpen(false);
                  await logout();
                  router.push("/");
                }}
              >
                <LogOut className="h-3.5 w-3.5" />
                Sign out
              </Button>
            </div>
          </div>
          <div
            className="flex-1 bg-black/35 backdrop-blur-[2px]"
            onClick={() => setMobileOpen(false)}
          />
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-30 flex lg:hidden h-14 items-center justify-between border-b border-[var(--border-default)] bg-[var(--bg-surface)]/95 backdrop-blur px-4">
          <button
            onClick={() => setMobileOpen(true)}
            aria-label="Open navigation"
            className="p-1.5 -ml-1.5 cursor-pointer"
          >
            <Menu className="h-5 w-5" />
          </button>
          <span
            className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider ${theme.pill}`}
          >
            {workspaceLabel}
          </span>
          <Link href="/discover" className="text-xs font-medium text-[var(--accent)]">
            Discover
          </Link>
        </header>
        <main className="flex-1 p-5 sm:p-6 lg:p-9 max-w-6xl w-full mx-auto animate-fade-up">
          {children}
        </main>
      </div>
    </div>
  );
}
