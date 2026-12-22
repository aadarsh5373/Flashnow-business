"use client";

import React from "react";
import { cn } from "@/lib/utils";

export function Card({
  className,
  children,
}: {
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div
      className={cn(
        "rounded-2xl border border-[var(--fn-border)] bg-[var(--fn-surface)] p-5 shadow-[0_1px_2px_rgba(23,23,23,0.03)]",
        className
      )}
    >
      {children}
    </div>
  );
}

export function Badge({
  children,
  variant = "neutral",
  className,
}: {
  children: React.ReactNode;
  variant?: "neutral" | "accent" | "dark" | "success" | "warn" | "danger" | "info";
  className?: string;
}) {
  const styles = {
    neutral: "bg-[var(--fn-elevated)] text-[var(--fn-muted)] border-[var(--fn-border)]",
    accent: "bg-[#F01E44] text-white border-[#D4183B]",
    dark: "bg-[#161616] text-white border-[#161616] dark:bg-white dark:text-[#161616]",
    success: "bg-emerald-500/12 text-emerald-800 dark:text-emerald-300 border-emerald-500/25",
    warn: "bg-amber-500/12 text-amber-800 dark:text-amber-300 border-amber-500/25",
    danger: "bg-rose-500/12 text-rose-800 dark:text-rose-300 border-rose-500/25",
    info: "bg-sky-500/12 text-sky-800 dark:text-sky-300 border-sky-500/25",
  };
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-0.5 text-[11px] font-semibold tracking-wide",
        styles[variant],
        className
      )}
    >
      {children}
    </span>
  );
}

export function Button({
  children,
  variant = "primary",
  size = "md",
  className,
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "accent" | "secondary" | "ghost" | "danger";
  size?: "sm" | "md" | "lg";
}) {
  const variants = {
    primary:
      "bg-[#161616] text-white hover:bg-[#2C2C2C] dark:bg-white dark:text-[#161616] dark:hover:bg-neutral-200",
    accent: "bg-[#F01E44] text-white hover:bg-[#D4183B]",
    secondary:
      "bg-[var(--fn-surface)] text-[var(--fn-ink)] border border-[var(--fn-border)] hover:bg-[var(--fn-elevated)]",
    ghost: "bg-transparent text-[var(--fn-muted)] hover:bg-[var(--fn-elevated)] hover:text-[var(--fn-ink)]",
    danger: "bg-rose-600 text-white hover:bg-rose-700",
  };
  const sizes = {
    sm: "h-8 px-3 text-xs rounded-lg",
    md: "h-10 px-4 text-sm rounded-xl",
    lg: "h-12 px-5 text-sm rounded-xl",
  };
  return (
    <button
      {...props}
      className={cn(
        "inline-flex items-center justify-center gap-2 font-semibold transition-colors disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer",
        variants[variant],
        sizes[size],
        className
      )}
    >
      {children}
    </button>
  );
}

export function ToggleSwitch({
  checked,
  onChange,
  disabled,
  danger,
  label,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  disabled?: boolean;
  danger?: boolean;
  label?: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={cn(
        "relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border transition-colors disabled:opacity-50",
        checked
          ? danger
            ? "bg-rose-700 border-rose-700"
            : "bg-[#F01E44] border-[#D4183B]"
          : "bg-[var(--fn-elevated)] border-[var(--fn-border)]"
      )}
    >
      <span
        className={cn(
          "inline-block h-4.5 w-4.5 rounded-full shadow transition-transform",
          checked ? "translate-x-5.5 bg-white" : "translate-x-0.5 bg-[var(--fn-muted)]"
        )}
      />
    </button>
  );
}

export function StatusBadge({ status }: { status: string }) {
  const map: Record<string, { label: string; variant: React.ComponentProps<typeof Badge>["variant"] }> = {
    NEW: { label: "New Order", variant: "accent" },
    STORE_CONFIRMED: { label: "Packing", variant: "info" },
    READY_FOR_PICKUP: { label: "Ready · OTP Active", variant: "accent" },
    RIDER_ASSIGNED: { label: "Rider Assigned", variant: "dark" },
    RIDER_AT_STORE: { label: "Rider At Store", variant: "warn" },
    PICKED_UP: { label: "Picked Up", variant: "info" },
    HELD_WAIT_BATCH: { label: "Held · Waiting Batch", variant: "warn" },
    OUT_FOR_DELIVERY: { label: "Out for Delivery", variant: "info" },
    DOORSTEP_TRIAL: { label: "Try & Buy (15m)", variant: "accent" },
    DELIVERED: { label: "Delivered", variant: "success" },
    RETURN_REQUESTED: { label: "Return Requested", variant: "warn" },
    RETURNED: { label: "Returned · CN Issued", variant: "neutral" },
    REJECTED_BY_STORE: { label: "Rejected", variant: "danger" },
    PENDING_VERIFICATION: { label: "Pending Review", variant: "warn" },
    APPROVED: { label: "Approved", variant: "success" },
    CHANGES_REQUESTED: { label: "Changes Requested", variant: "warn" },
    REJECTED: { label: "Rejected", variant: "danger" },
    SUSPENDED: { label: "Suspended", variant: "danger" },
  };
  const cfg = map[status] ?? { label: status.replace(/_/g, " "), variant: "neutral" as const };
  return <Badge variant={cfg.variant}>{cfg.label}</Badge>;
}

export function ProgressBar({
  value,
  max,
  tone = "dark",
}: {
  value: number;
  max: number;
  tone?: "dark" | "accent" | "warn" | "danger";
}) {
  const pct = max > 0 ? Math.min(100, Math.round((value / max) * 100)) : 0;
  const fill =
    tone === "accent"
      ? "bg-[#F01E44]"
      : tone === "warn"
        ? "bg-amber-500"
        : tone === "danger"
          ? "bg-[#C71C3B]"
          : "bg-[#161616] dark:bg-[#F01E44]";
  return (
    <div className="h-2.5 w-full overflow-hidden rounded-full bg-[var(--fn-elevated)] border border-[var(--fn-border)]">
      <div className={cn("h-full rounded-full transition-all duration-300", fill)} style={{ width: `${pct}%` }} />
    </div>
  );
}

export function BrandMark({ subtitle }: { subtitle?: string }) {
  return (
    <div className="flex items-center gap-2.5">
      <img
        src="/flashnow-logo.png"
        alt="FlashNow Logo"
        className="h-9 w-9 rounded-xl object-cover shadow-sm shrink-0"
      />
      <div className="leading-tight">
        <div className="text-sm font-bold tracking-tight text-[var(--fn-ink)]">
          FlashNow <span className="font-normal text-[var(--fn-muted)]">Business</span>
        </div>
        {subtitle && (
          <div className="text-[11px] font-medium text-[var(--fn-muted)]">{subtitle}</div>
        )}
      </div>
    </div>
  );
}

export function Input({
  className,
  ...props
}: React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      {...props}
      className={cn(
        "h-10 w-full rounded-xl border border-[var(--fn-border)] bg-[var(--fn-surface)] px-3 text-sm text-[var(--fn-ink)] placeholder:text-[var(--fn-muted)]/70 focus:border-[#161616] dark:focus:border-[#F01E44] focus:outline-none transition-colors",
        className
      )}
    />
  );
}
