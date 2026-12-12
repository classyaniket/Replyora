import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export function StatCard({
  label,
  value,
  change,
  icon,
  tone = "default",
}: {
  label: string;
  value: string | number;
  change?: string;
  icon?: ReactNode;
  tone?: "default" | "brand" | "success" | "warning" | "danger";
}) {
  const toneClasses = {
    default: "bg-[var(--bg-muted)] text-[var(--fg-muted)]",
    brand: "bg-[var(--accent-soft)] text-[var(--accent)]",
    success: "bg-[var(--success-soft)] text-[var(--success)]",
    warning: "bg-[var(--warning-soft)] text-[var(--warning)]",
    danger: "bg-[var(--danger-soft)] text-[var(--danger)]",
  };
  return (
    <div className="card card-pad">
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <p className="text-sm font-medium text-[var(--fg-muted)]">{label}</p>
          <p className="kpi-value mt-2">{value}</p>
          {change ? <p className="mt-2 text-xs text-[var(--fg-subtle)]">{change}</p> : null}
        </div>
        {icon ? (
          <div className={cn("flex h-10 w-10 shrink-0 items-center justify-center rounded-xl", toneClasses[tone])}>
            {icon}
          </div>
        ) : null}
      </div>
    </div>
  );
}
