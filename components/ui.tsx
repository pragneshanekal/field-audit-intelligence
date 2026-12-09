import type { ReactNode } from "react";
import type { Severity } from "@/lib/schemas";

export const SEVERITY_STYLE: Record<Severity, string> = {
  critical: "bg-red-600 text-white",
  high: "bg-orange-500 text-white",
  medium: "bg-amber-200 text-amber-950",
  low: "bg-slate-200 text-slate-800",
};

export function SeverityBadge({ s }: { s: Severity }) {
  return <span className={`rounded px-2 py-0.5 text-xs font-semibold uppercase tracking-wide ${SEVERITY_STYLE[s]}`}>{s}</span>;
}

export function Chip({ children, tone = "slate", title }: { children: ReactNode; tone?: "slate" | "green" | "amber" | "blue" | "red" | "violet"; title?: string }) {
  const tones = {
    slate: "bg-slate-100 text-slate-700 ring-slate-200",
    green: "bg-emerald-50 text-emerald-800 ring-emerald-200",
    amber: "bg-amber-50 text-amber-900 ring-amber-200",
    blue: "bg-sky-50 text-sky-800 ring-sky-200",
    red: "bg-red-50 text-red-800 ring-red-200",
    violet: "bg-violet-50 text-violet-800 ring-violet-200",
  };
  return (
    <span title={title} className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset ${tones[tone]}`}>
      {children}
    </span>
  );
}

export function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <section className={`rounded-xl border border-slate-200 bg-white p-4 shadow-sm ${className}`}>{children}</section>;
}

export function Button({
  children,
  onClick,
  variant = "primary",
  disabled,
  type = "button",
  className = "",
}: {
  children: ReactNode;
  onClick?: () => void;
  variant?: "primary" | "secondary" | "ghost" | "danger";
  disabled?: boolean;
  type?: "button" | "submit";
  className?: string;
}) {
  const v = {
    primary: "bg-emerald-800 text-white hover:bg-emerald-900 disabled:bg-slate-300",
    secondary: "bg-white text-slate-800 ring-1 ring-slate-300 hover:bg-slate-50 disabled:text-slate-400",
    ghost: "text-slate-700 hover:bg-slate-100 disabled:text-slate-400",
    danger: "bg-white text-red-700 ring-1 ring-red-200 hover:bg-red-50",
  };
  return (
    <button type={type} onClick={onClick} disabled={disabled} className={`rounded-lg px-3 py-2 text-sm font-medium transition ${v[variant]} ${className}`}>
      {children}
    </button>
  );
}

export function Spinner({ label }: { label: string }) {
  return (
    <span className="inline-flex items-center gap-2 text-sm text-slate-600">
      <span className="h-4 w-4 animate-spin rounded-full border-2 border-slate-300 border-t-emerald-700" />
      {label}
    </span>
  );
}

export function Stars({ n }: { n: number }) {
  return (
    <span aria-label={`${n} stars`} className="text-amber-500">
      {"★".repeat(n)}
      <span className="text-slate-300">{"★".repeat(5 - n)}</span>
    </span>
  );
}
