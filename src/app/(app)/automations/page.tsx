import Link from "next/link";
import { Plus, Zap, ArrowRight, Search } from "lucide-react";
import { PageHeader } from "@/components/ui/page-header";
import { DataSourceBanner } from "@/components/ui/data-source-banner";
import { StatusBadge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { listAutomations } from "@/lib/data";
import { formatDateTime } from "@/lib/utils";

export const dynamic = "force-dynamic";

export default async function AutomationsPage({
  searchParams,
}: {
  searchParams: { q?: string; status?: string };
}) {
  const res = await listAutomations();
  const q = (searchParams.q ?? "").trim().toLowerCase();
  const statusFilter = (searchParams.status ?? "").trim().toLowerCase();

  const filtered = res.items.filter((a) => {
    if (statusFilter && a.status !== statusFilter) return false;
    if (!q) return true;
    const hay = `${a.name} ${a.postLabel ?? ""} ${a.keywords.join(" ")} ${a.status}`.toLowerCase();
    return hay.includes(q);
  });

  const counts = {
    all: res.items.length,
    active: res.items.filter((a) => a.status === "active").length,
    paused: res.items.filter((a) => a.status === "paused").length,
    draft: res.items.filter((a) => a.status === "draft").length,
  };

  const filters = [
    { label: "All", value: "", count: counts.all },
    { label: "Active", value: "active", count: counts.active },
    { label: "Paused", value: "paused", count: counts.paused },
    { label: "Draft", value: "draft", count: counts.draft },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Automations"
        title="Comment-to-DM automations"
        description="Create and manage automations that reply to comments and send DMs using official Meta APIs. Keep rules clear, safe, and compliant."
        actions={
          <Link href="/automations/new" className="btn-primary">
            <Plus size={16} />
            New automation
          </Link>
        }
      />

      <DataSourceBanner source={res.source} notice={res.notice} />

      <div className="card card-pad">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap gap-2">
            {filters.map((f) => {
              const active = statusFilter === f.value || (!statusFilter && f.value === "");
              const href = f.value ? `/automations?status=${encodeURIComponent(f.value)}` : "/automations";
              return (
                <Link
                  key={f.label}
                  href={href}
                  className={`inline-flex items-center gap-2 rounded-xl px-3 py-2 text-sm font-medium transition ${
                    active
                      ? "bg-[var(--accent-soft)] text-[var(--accent)]"
                      : "bg-[var(--bg-muted)] text-[var(--fg-muted)] hover:text-[var(--fg)]"
                  }`}
                >
                  <span>{f.label}</span>
                  <span className={`rounded-md px-1.5 py-0.5 text-[11px] ${active ? "bg-white/70 dark:bg-white/10" : "bg-[var(--bg-elevated)]"}`}>
                    {f.count}
                  </span>
                </Link>
              );
            })}
          </div>
          <form action="/automations" method="get" className="relative w-full lg:max-w-xs">
            {statusFilter ? <input type="hidden" name="status" value={statusFilter} /> : null}
            <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--fg-subtle)]" />
            <input
              name="q"
              defaultValue={searchParams.q ?? ""}
              placeholder="Search automations..."
              className="input pl-9"
            />
          </form>
        </div>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          icon={<Zap size={24} />}
          title={res.items.length === 0 ? "No automations yet" : "No automations match your filters"}
          description={
            res.items.length === 0
              ? "Create your first automation to reply to comments and send a DM when someone uses your keyword."
              : "Try a different search or status filter."
          }
          action={
            res.items.length === 0 ? (
              <Link href="/automations/new" className="btn-primary">
                <Plus size={16} />
                Create automation
              </Link>
            ) : (
              <Link href="/automations" className="btn-secondary">Clear filters</Link>
            )
          }
        />
      ) : (
        <div className="grid gap-4">
          {filtered.map((a) => (
            <Link key={a.id} href={`/automations/${a.id}`} className="card block p-5 transition hover:shadow-lift sm:p-6">
              <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="truncate text-base font-semibold text-[var(--fg)]">{a.name}</h2>
                    <StatusBadge status={a.status} />
                    {a.followGateEnabled ? <span className="pill">Follow gate: {a.followGateMode.replace(/_/g, " ")}</span> : null}
                  </div>
                  <p className="mt-2 text-sm text-[var(--fg-muted)]">
                    {a.triggerScope === "all_posts" ? "All posts" : a.triggerScope === "next_post" ? "Next post" : "Specific post"}
                    {a.postLabel ? ` · ${a.postLabel}` : ""}
                  </p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <span className="pill">
                      {a.matchMode === "any" ? "Any comment" : `${a.keywordMatchType === "exact" ? "Exact" : "Contains"}: ${a.keywords.slice(0, 4).join(", ") || "No keywords"}`}
                    </span>
                    {a.publicReplyEnabled ? <span className="pill">Public reply on</span> : <span className="pill">Public reply off</span>}
                    {a.openingDmEnabled ? <span className="pill">Opening DM + button</span> : <span className="pill">Direct private reply</span>}
                    {a.mainDmLinkUrl ? <span className="pill">Link attached</span> : null}
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-3 sm:grid-cols-5 lg:w-[360px] lg:shrink-0">
                  <div className="rounded-xl bg-[var(--bg-muted)]/60 px-3 py-2.5">
                    <p className="text-[11px] text-[var(--fg-subtle)]">Triggered</p>
                    <p className="mt-1 text-sm font-semibold text-[var(--fg)]">{a.stats.triggered}</p>
                  </div>
                  <div className="rounded-xl bg-[var(--bg-muted)]/60 px-3 py-2.5">
                    <p className="text-[11px] text-[var(--fg-subtle)]">DMs sent</p>
                    <p className="mt-1 text-sm font-semibold text-[var(--fg)]">{a.stats.dmsSent}</p>
                  </div>
                  <div className="rounded-xl bg-[var(--bg-muted)]/60 px-3 py-2.5">
                    <p className="text-[11px] text-[var(--fg-subtle)]">Taps</p>
                    <p className="mt-1 text-sm font-semibold text-[var(--fg)]">{a.stats.buttonTaps}</p>
                  </div>
                  <div className="rounded-xl bg-[var(--bg-muted)]/60 px-3 py-2.5">
                    <p className="text-[11px] text-[var(--fg-subtle)]">Clicks</p>
                    <p className="mt-1 text-sm font-semibold text-[var(--fg)]">{a.stats.linkClicks}</p>
                  </div>
                  <div className="rounded-xl bg-[var(--bg-muted)]/60 px-3 py-2.5">
                    <p className="text-[11px] text-[var(--fg-subtle)]">Updated</p>
                    <p className="mt-1 text-xs font-medium text-[var(--fg)]">{formatDateTime(a.updatedAt, { short: true })}</p>
                  </div>
                </div>
              </div>
              <div className="mt-4 flex items-center justify-between border-t pt-4 text-sm">
                <span className="text-[var(--fg-muted)]">
                  {a.lastTriggeredAt ? `Last triggered ${formatDateTime(a.lastTriggeredAt, { short: true })}` : "Not triggered yet"}
                </span>
                <span className="inline-flex items-center gap-1 font-medium text-brand-600">
                  Edit <ArrowRight size={14} />
                </span>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
