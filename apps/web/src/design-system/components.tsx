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
    "inline-flex items-center justify-center gap-2 font-medium rounded-[6px] border transition-all duration-150 ease-out active:scale-[0.985] disabled:opacity-50 disabled:cursor-not-allowed disabled:active:scale-100 cursor-pointer whitespace-nowrap";
  const variants: Record<ButtonVariant, string> = {
    primary:
      "bg-[var(--accent)] text-[var(--accent-text)] border-[var(--accent)] shadow-[0_1px_2px_rgba(23,64,49,0.22)] hover:bg-[var(--accent-hover)] hover:border-[var(--accent-hover)] hover:shadow-[0_4px_12px_-3px_rgba(23,64,49,0.35)]",
    secondary:
      "bg-[var(--bg-surface)] text-[var(--ink-primary)] border-[var(--border-strong)] shadow-[var(--shadow-xs)] hover:bg-[var(--bg-elevated)] hover:border-[var(--accent)]/45 hover:text-[var(--accent)]",
    ghost:
      "bg-transparent text-[var(--ink-secondary)] border-transparent hover:bg-[var(--bg-subtle)] hover:text-[var(--ink-primary)]",
    danger:
      "bg-[var(--danger)] text-white border-[var(--danger)] shadow-[0_1px_2px_rgba(159,50,39,0.22)] hover:brightness-95",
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
type BadgeTone = "neutral" | "accent" | "earth" | "teal" | "success" | "warning" | "danger";

export function Badge({
  children,
  tone = "neutral",
}: {
  children: React.ReactNode;
  tone?: BadgeTone;
}) {
  const tones: Record<BadgeTone, { wrap: string; dot: string }> = {
    neutral: {
      wrap: "bg-[var(--bg-subtle)] text-[var(--ink-secondary)] border-[var(--border-default)]",
      dot: "bg-[#8c8578]",
    },
    accent: {
      wrap: "bg-[var(--accent-soft)] text-[var(--accent)] border-[var(--accent-border)]",
      dot: "bg-[var(--accent)]",
    },
    earth: {
      wrap: "bg-[var(--earth-soft)] text-[var(--earth)] border-[var(--earth-border)]",
      dot: "bg-[var(--earth)]",
    },
    teal: {
      wrap: "bg-[var(--teal-soft)] text-[var(--teal)] border-[var(--teal-border)]",
      dot: "bg-[var(--teal)]",
    },
    success: {
      wrap: "bg-[var(--success-soft)] text-[var(--success)] border-[var(--success-border)]",
      dot: "bg-[#1f8a57]",
    },
    warning: {
      wrap: "bg-[var(--warning-soft)] text-[var(--warning)] border-[var(--warning-border)]",
      dot: "bg-[#c98718]",
    },
    danger: {
      wrap: "bg-[var(--danger-soft)] text-[var(--danger)] border-[var(--danger-border)]",
      dot: "bg-[var(--danger)]",
    },
  };
  const t = tones[tone];
  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 text-[10.5px] font-semibold uppercase tracking-wider border rounded-full ${t.wrap}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full shrink-0 ${t.dot}`} />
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
      return "teal";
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
      <span className="block text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-secondary)]">
        {label}
      </span>
      {children}
      {hint && !error && (
        <span className="block text-xs text-[var(--ink-muted)]">{hint}</span>
      )}
      {error && <span className="block text-xs font-medium text-[var(--danger)]">{error}</span>}
    </label>
  );
}

export const inputClass =
  "w-full rounded-[6px] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-2 text-sm text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] shadow-[var(--shadow-xs)] transition-all duration-150 hover:border-[var(--accent)]/50 focus:border-[var(--accent)] focus:ring-2 focus:ring-[var(--accent)]/15 focus:outline-none";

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
      className={`border border-[var(--border-default)] bg-[var(--bg-surface)] rounded-[8px] shadow-[var(--shadow-sm)] transition-shadow duration-200 ${className}`}
    >
      {(title || actions) && (
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[var(--border-default)] bg-[var(--bg-elevated)]/65 px-5 py-4 rounded-t-[8px]">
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
    <div className="flex flex-col items-center justify-center rounded-[8px] border border-dashed border-[var(--border-strong)] bg-[var(--bg-elevated)] px-6 py-12 text-center">
      <div className="flex h-12 w-12 items-center justify-center rounded-full bg-[var(--accent-soft)] text-[var(--accent)] border border-[var(--accent-border)]">
        <Inbox className="h-5 w-5 stroke-[1.75]" />
      </div>
      <h3 className="mt-4 text-sm font-semibold text-[var(--ink-primary)]">{title}</h3>
      <p className="mt-1.5 max-w-md text-xs text-[var(--ink-muted)] leading-relaxed">
        {description}
      </p>
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function LoadingState({ label = "Loading..." }: { label?: string }) {
  return (
    <div className="flex items-center justify-center gap-2.5 py-12 text-sm text-[var(--ink-muted)]">
      <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[var(--accent-soft)]">
        <Loader2 className="h-3.5 w-3.5 animate-spin text-[var(--accent)]" />
      </span>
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
      className="flex items-start justify-between gap-3 rounded-[6px] border border-[var(--danger-border)] bg-[var(--danger-soft)] px-4 py-3 text-xs text-[var(--danger)] shadow-[var(--shadow-xs)]"
    >
      <div className="flex items-start gap-2">
        <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
        <span>{message}</span>
      </div>
      {onRetry && (
        <button
          onClick={onRetry}
          className="underline font-semibold shrink-0 cursor-pointer hover:opacity-80"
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
    <div className="rounded-[6px] border border-[var(--earth-border)] bg-[var(--earth-soft)] px-4 py-3.5 text-xs text-[var(--ink-secondary)] shadow-[var(--shadow-xs)]">
      <p className="font-semibold text-[var(--earth)]">{title}</p>
      <div className="mt-1 leading-relaxed">{children}</div>
    </div>
  );
}
