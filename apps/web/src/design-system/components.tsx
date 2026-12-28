"use client";

import React from "react";
import { AlertCircle, Inbox, Loader2 } from "lucide-react";

/* ─── Button ──────────────────────────────────────────────────────────────── */
type ButtonVariant = "primary" | "secondary" | "ghost" | "danger";

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: "sm" | "md" | "lg";
  loading?: boolean;
}

export function Button({
  variant = "primary",
  size = "md",
  loading = false,
  className = "",
  children,
  disabled,
  ...props
}: ButtonProps) {
  const base =
    "inline-flex items-center justify-center gap-2 font-medium transition-colors rounded-[4px] border disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer whitespace-nowrap";
  const variants: Record<ButtonVariant, string> = {
    primary:
      "bg-[var(--accent)] text-[var(--accent-text)] border-[var(--accent)] hover:bg-[var(--accent-hover)]",
    secondary:
      "bg-[var(--bg-surface)] text-[var(--ink-primary)] border-[var(--border-strong)] hover:bg-[var(--bg-subtle)]",
    ghost:
      "bg-transparent text-[var(--ink-secondary)] border-transparent hover:bg-[var(--bg-subtle)] hover:text-[var(--ink-primary)]",
    danger:
      "bg-[var(--danger)] text-white border-[var(--danger)] hover:opacity-90",
  };
  const sizes = {
    sm: "text-xs px-3 py-1.5",
    md: "text-sm px-4 py-2",
    lg: "text-sm px-6 py-2.5",
  };
  return (
    <button
      disabled={disabled || loading}
      className={`${base} ${variants[variant]} ${sizes[size]} ${className}`}
      {...props}
    >
      {loading && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
      {children}
    </button>
  );
}

/* ─── Status Badge ────────────────────────────────────────────────────────── */
type BadgeTone = "neutral" | "accent" | "earth" | "success" | "warning" | "danger";

export function Badge({
  children,
  tone = "neutral",
}: {
  children: React.ReactNode;
  tone?: BadgeTone;
}) {
  const tones: Record<BadgeTone, string> = {
    neutral: "bg-[var(--bg-subtle)] text-[var(--ink-secondary)] border-[var(--border-default)]",
    accent: "bg-[var(--accent-soft)] text-[var(--accent)] border-[#c6d6ca]",
    earth: "bg-[var(--earth-soft)] text-[var(--earth)] border-[#e2ceb8]",
    success: "bg-[var(--success-soft)] text-[var(--success)] border-[#bdd9c7]",
    warning: "bg-[var(--warning-soft)] text-[var(--warning)] border-[#e5d2a7]",
    danger: "bg-[var(--danger-soft)] text-[var(--danger)] border-[#e6bfb9]",
  };
  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 text-[11px] font-medium uppercase tracking-wider border rounded-[3px] ${tones[tone]}`}
    >
      {children}
    </span>
  );
}

export function statusTone(status: string): BadgeTone {
  switch (status.toUpperCase()) {
    case "ACTIVE":
    case "VERIFIED":
    case "APPROVED":
    case "COMPLETED":
    case "RESOLVED":
      return "success";
    case "PENDING_VERIFICATION":
    case "PENDING_REVIEW":
    case "OFFERED":
    case "MATCHING":
    case "REQUESTED":
    case "OPEN":
    case "UNDER_REVIEW":
      return "warning";
    case "ACCEPTED":
    case "IN_PROGRESS":
      return "accent";
    case "SUSPENDED":
    case "REJECTED":
    case "DISPUTED":
    case "FAILED":
    case "REVOKED":
      return "danger";
    default:
      return "neutral";
  }
}

/* ─── Form Controls ───────────────────────────────────────────────────────── */
export function Field({
  label,
  error,
  hint,
  children,
}: {
  label: string;
  error?: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <label className="block space-y-1.5">
      <span className="block text-xs font-medium uppercase tracking-wider text-[var(--ink-secondary)]">
        {label}
      </span>
      {children}
      {hint && !error && (
        <span className="block text-xs text-[var(--ink-muted)]">{hint}</span>
      )}
      {error && <span className="block text-xs text-[var(--danger)]">{error}</span>}
    </label>
  );
}

export const inputClass =
  "w-full rounded-[4px] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-2 text-sm text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] focus:border-[var(--accent)] focus:outline-none";

/* ─── Surface Panel ───────────────────────────────────────────────────────── */
export function Panel({
  title,
  description,
  actions,
  children,
  className = "",
}: {
  title?: string;
  description?: string;
  actions?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section
      className={`border border-[var(--border-default)] bg-[var(--bg-surface)] rounded-[4px] ${className}`}
    >
      {(title || actions) && (
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[var(--border-default)] px-5 py-4">
          <div>
            {title && (
              <h2 className="text-sm font-semibold tracking-tight text-[var(--ink-primary)]">
                {title}
              </h2>
            )}
            {description && (
              <p className="mt-0.5 text-xs text-[var(--ink-muted)]">{description}</p>
            )}
          </div>
          {actions && <div className="flex items-center gap-2">{actions}</div>}
        </div>
      )}
      <div className="p-5">{children}</div>
    </section>
  );
}

/* ─── Honest Empty / Loading / Error States ───────────────────────────────── */
export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-[4px] border border-dashed border-[var(--border-strong)] bg-[var(--bg-canvas)] px-6 py-12 text-center">
      <Inbox className="h-7 w-7 text-[var(--ink-muted)] stroke-[1.5]" />
      <h3 className="mt-3 text-sm font-semibold text-[var(--ink-primary)]">{title}</h3>
      <p className="mt-1 max-w-md text-xs text-[var(--ink-muted)] leading-relaxed">
        {description}
      </p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function LoadingState({ label = "Loading..." }: { label?: string }) {
  return (
    <div className="flex items-center justify-center gap-2.5 py-12 text-sm text-[var(--ink-muted)]">
      <Loader2 className="h-4 w-4 animate-spin text-[var(--accent)]" />
      <span>{label}</span>
    </div>
  );
}

export function ErrorBanner({
  message,
  onRetry,
}: {
  message: string;
  onRetry?: () => void;
}) {
  return (
    <div
      role="alert"
      className="flex items-start justify-between gap-3 rounded-[4px] border border-[#e6bfb9] bg-[var(--danger-soft)] px-4 py-3 text-xs text-[var(--danger)]"
    >
      <div className="flex items-start gap-2">
        <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
        <span>{message}</span>
      </div>
      {onRetry && (
        <button
          onClick={onRetry}
          className="underline font-medium shrink-0 cursor-pointer"
        >
          Retry
        </button>
      )}
    </div>
  );
}

export function NoticeBanner({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <div className="rounded-[4px] border border-[#e2ceb8] bg-[var(--earth-soft)] px-4 py-3 text-xs text-[var(--ink-secondary)]">
      <p className="font-semibold text-[var(--earth)]">{title}</p>
      <div className="mt-1 leading-relaxed">{children}</div>
    </div>
  );
}
