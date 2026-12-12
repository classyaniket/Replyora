import { cn } from "@/lib/utils";

type Tone = "default" | "brand" | "success" | "warning" | "danger" | "muted";

const tones: Record<Tone, string> = {
  default: "bg-[var(--bg-muted)] text-[var(--fg-muted)]",
  brand: "bg-[var(--accent-soft)] text-[var(--accent)]",
  success: "bg-[var(--success-soft)] text-[var(--success)]",
  warning: "bg-[var(--warning-soft)] text-[var(--warning)]",
  danger: "bg-[var(--danger-soft)] text-[var(--danger)]",
  muted: "bg-transparent text-[var(--fg-subtle)] border",
};

export function Badge({
  children,
  tone = "default",
  className,
  dot = false,
}: {
  children: React.ReactNode;
  tone?: Tone;
  className?: string;
  dot?: boolean;
}) {
  return (
    <span className={cn("badge", tones[tone], className)}>
      {dot ? <span className="h-1.5 w-1.5 rounded-full bg-current" /> : null}
      {children}
    </span>
  );
}

export function StatusBadge({ status }: { status: string }) {
  const map: Record<string, { label: string; tone: Tone }> = {
    active: { label: "Active", tone: "success" },
    paused: { label: "Paused", tone: "warning" },
    draft: { label: "Draft", tone: "default" },
    needs_attention: { label: "Needs attention", tone: "warning" },
    error: { label: "Error", tone: "danger" },
    archived: { label: "Archived", tone: "muted" },
    connected: { label: "Connected", tone: "success" },
    disconnected: { label: "Disconnected", tone: "muted" },
    needs_reconnect: { label: "Needs reconnect", tone: "warning" },
    queued: { label: "Queued", tone: "brand" },
    completed: { label: "Completed", tone: "success" },
    ready: { label: "Scheduled", tone: "brand" },
    waiting: { label: "Waiting for tap", tone: "warning" },
    retry: { label: "Retry", tone: "warning" },
    processing: { label: "Processing", tone: "brand" },
    sent: { label: "Sent", tone: "success" },
    failed: { label: "Failed", tone: "danger" },
    dead_letter: { label: "Dead letter", tone: "danger" },
    cancelled: { label: "Cancelled", tone: "muted" },
    skipped: { label: "Skipped", tone: "muted" },
    ok: { label: "OK", tone: "success" },
    info: { label: "Info", tone: "brand" },
    warning: { label: "Warning", tone: "warning" },
    published: { label: "Published", tone: "success" },
    closed: { label: "Closed", tone: "muted" },
  };
  const entry = map[status] ?? { label: status.replace(/_/g, " "), tone: "default" as Tone };
  return <Badge tone={entry.tone} dot>{entry.label}</Badge>;
}
