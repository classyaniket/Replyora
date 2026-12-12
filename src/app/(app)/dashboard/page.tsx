import Link from "next/link";
import { ArrowRight, Zap, MessageSquare, MousePointerClick, AlertTriangle, CheckCircle2, Circle } from "lucide-react";
import { PageHeader } from "@/components/ui/page-header";
import { StatCard } from "@/components/ui/stat-card";
import { DataSourceBanner } from "@/components/ui/data-source-banner";
import { StatusBadge } from "@/components/ui/badge";
import { ActivityChart } from "@/components/dashboard/activity-chart";
import { listAutomations, listDailyMetrics, listEvents } from "@/lib/data";
import { isSupabaseConfigured, isMetaConfigured, isOwnerAuthConfigured, isTokenEncryptionConfigured, getMetaOAuthRedirectUri, getWebhookCallbackUrl } from "@/lib/env";
import { formatDateTime, percent } from "@/lib/utils";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const [automationsRes, metricsRes, eventsRes] = await Promise.all([
    listAutomations(),
    listDailyMetrics(14),
    listEvents(8),
  ]);

  const automations = automationsRes.items;
  const metrics = metricsRes.items;
  const events = eventsRes.items;
  const unavailable = [automationsRes, metricsRes, eventsRes].find((res) => res.source === "unavailable");
  const hasMetrics = metricsRes.source === "database";

  const activeAutomations = automations.filter((a) => a.status === "active").length;
  const totals = metrics.reduce(
    (acc, d) => {
      acc.comments += d.commentsReceived;
      acc.triggered += d.automationsTriggered;
      acc.sent += d.dmsSent;
      acc.failed += d.dmsFailed;
      acc.taps += d.buttonTaps;
      acc.clicks += d.linkClicks;
      return acc;
    },
    { comments: 0, triggered: 0, sent: 0, failed: 0, taps: 0, clicks: 0 },
  );

  const setupChecks = [
    { label: "Owner login configured", ok: isOwnerAuthConfigured(), hint: "Set APP_SESSION_SECRET and OWNER_PASSWORD." },
    { label: "Supabase connected", ok: isSupabaseConfigured(), hint: "Add Supabase URL and keys." },
    { label: "Meta app configured", ok: isMetaConfigured(), hint: "Add META_APP_ID, META_APP_SECRET, META_WEBHOOK_VERIFY_TOKEN." },
    { label: "Token encryption configured", ok: isTokenEncryptionConfigured(), hint: "Set TOKEN_ENCRYPTION_KEY (base64 32 bytes)." },
  ];
  const setupDone = setupChecks.filter((c) => c.ok).length;

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Overview"
        title="Dashboard"
        description="A clear view of your Instagram automations, delivery health, and what needs attention."
        actions={
          <Link href="/automations/new" className="btn-primary">
            <Zap size={16} />
            New automation
          </Link>
        }
      />

      {unavailable && <DataSourceBanner source={unavailable.source} notice={unavailable.notice} />}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Active automations"
          value={automationsRes.source === "database" ? activeAutomations : "—"}
          change={automationsRes.source !== "database" ? undefined : `${automations.length} total automations`}
          icon={<Zap size={18} />}
          tone="brand"
        />
        <StatCard
          label="Comments received (14d)"
          value={hasMetrics ? totals.comments : "—"}
          change={!hasMetrics ? undefined : `${totals.triggered} automations triggered`}
          icon={<MessageSquare size={18} />}
          tone="default"
        />
        <StatCard
          label="DMs sent (14d)"
          value={hasMetrics ? totals.sent : "—"}
          change={!hasMetrics ? undefined : totals.failed > 0 ? `${totals.failed} failed` : "No failures recorded"}
          icon={<CheckCircle2 size={18} />}
          tone={totals.failed > 0 ? "warning" : "success"}
        />
        <StatCard
          label="Button taps (14d)"
          value={hasMetrics ? totals.taps : "—"}
          change={!hasMetrics ? undefined : totals.triggered > 0 ? `${percent(totals.taps, totals.triggered)}% of triggers` : "No triggers yet"}
          icon={<MousePointerClick size={18} />}
          tone="brand"
        />
      </div>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
        <div className="card card-pad">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <h2 className="section-title">Activity</h2>
              <p className="mt-1 text-sm text-[var(--fg-muted)]">Triggers and confirmed private replies over the last 14 days.</p>
            </div>
            <div className="flex items-center gap-3 text-xs text-[var(--fg-muted)]">
              <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-[#6a5cff]" />Triggered</span>
              <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-[#2abf90]" />Private replies sent</span>
            </div>
          </div>
          <div className="mt-5">
            {metrics.length > 0 ? (
              <ActivityChart data={metrics} />
            ) : (
              <div className="flex h-[280px] items-center justify-center rounded-xl border border-dashed bg-[var(--bg-muted)]/40 text-sm text-[var(--fg-muted)]">
                No activity data yet. Events will appear here once your automations run.
              </div>
            )}
          </div>
        </div>

        <div className="card card-pad">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h2 className="section-title">Setup checklist</h2>
              <p className="mt-1 text-sm text-[var(--fg-muted)]">{setupDone} of {setupChecks.length} complete</p>
            </div>
            <div className="rounded-xl bg-[var(--bg-muted)] px-3 py-2 text-xs font-semibold text-[var(--fg-muted)]">
              {setupDone}/{setupChecks.length}
            </div>
          </div>
          <div className="mt-4 space-y-3">
            {setupChecks.map((check) => (
              <div key={check.label} className="flex items-start gap-3 rounded-xl border bg-[var(--bg-muted)]/30 px-3 py-3">
                {check.ok ? (
                  <CheckCircle2 size={18} className="mt-0.5 shrink-0 text-emerald-500" />
                ) : (
                  <Circle size={18} className="mt-0.5 shrink-0 text-[var(--fg-subtle)]" />
                )}
                <div className="min-w-0">
                  <p className="text-sm font-medium text-[var(--fg)]">{check.label}</p>
                  {!check.ok ? <p className="mt-0.5 text-xs text-[var(--fg-muted)]">{check.hint}</p> : null}
                </div>
              </div>
            ))}
          </div>
          <div className="mt-4 rounded-xl border bg-[var(--bg-muted)]/30 px-3 py-3">
            <p className="text-xs font-medium text-[var(--fg)]">Meta callback URLs (copy when configuring)</p>
            <p className="mt-2 text-[11px] text-[var(--fg-muted)]">OAuth redirect</p>
            <p className="mt-0.5 break-all font-mono text-[11px] text-[var(--fg)]">{getMetaOAuthRedirectUri()}</p>
            <p className="mt-2 text-[11px] text-[var(--fg-muted)]">Webhook callback</p>
            <p className="mt-0.5 break-all font-mono text-[11px] text-[var(--fg)]">{getWebhookCallbackUrl()}</p>
          </div>
          <Link href="/settings/connection" className="mt-4 inline-flex items-center gap-2 text-sm font-medium text-brand-600 hover:text-brand-700">
            Open connection settings <ArrowRight size={15} />
          </Link>
        </div>
      </div>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)]">
        <div className="card">
          <div className="flex items-center justify-between gap-4 border-b px-5 py-4 sm:px-6">
            <div>
              <h2 className="section-title">Automations</h2>
              <p className="mt-1 text-sm text-[var(--fg-muted)]">Your latest automations and their status.</p>
            </div>
            <Link href="/automations" className="btn-ghost btn-sm">
              View all <ArrowRight size={14} />
            </Link>
          </div>
          <div className="divide-y">
            {automations.slice(0, 5).map((a) => (
              <Link key={a.id} href={`/automations/${a.id}`} className="flex items-center gap-4 px-5 py-4 transition hover:bg-[var(--bg-muted)]/40 sm:px-6">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="truncate text-sm font-semibold text-[var(--fg)]">{a.name}</p>
                    <StatusBadge status={a.status} />
                  </div>
                  <p className="mt-1 truncate text-xs text-[var(--fg-muted)]">
                    {a.matchMode === "any" ? "Any comment" : `Keywords: ${a.keywords.slice(0, 3).join(", ")}${a.keywords.length > 3 ? "…" : ""}`}
                    {a.postLabel ? ` · ${a.postLabel}` : ""}
                  </p>
                </div>
                <div className="hidden text-right sm:block">
                  <p className="text-sm font-medium text-[var(--fg)]">{a.stats.triggered}</p>
                  <p className="text-xs text-[var(--fg-subtle)]">triggered</p>
                </div>
                <ArrowRight size={16} className="shrink-0 text-[var(--fg-subtle)]" />
              </Link>
            ))}
            {automations.length === 0 && (
              <div className="px-6 py-10 text-center">
                <p className="text-sm font-medium text-[var(--fg)]">No automations yet</p>
                <p className="mt-1 text-sm text-[var(--fg-muted)]">Create your first comment-to-DM automation.</p>
                <Link href="/automations/new" className="btn-primary btn-sm mt-4">Create automation</Link>
              </div>
            )}
          </div>
        </div>

        <div className="card">
          <div className="flex items-center justify-between gap-4 border-b px-5 py-4 sm:px-6">
            <div>
              <h2 className="section-title">Recent activity</h2>
              <p className="mt-1 text-sm text-[var(--fg-muted)]">Latest events from webhooks and sends.</p>
            </div>
            <Link href="/analytics" className="btn-ghost btn-sm">
              View all <ArrowRight size={14} />
            </Link>
          </div>
          <div className="divide-y">
            {events.map((ev) => (
              <div key={ev.id} className="px-5 py-4 sm:px-6">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <StatusBadge status={ev.status} />
                      <span className="text-[11px] text-[var(--fg-subtle)]">{ev.eventType}</span>
                    </div>
                    <p className="mt-1.5 text-sm text-[var(--fg)]">{ev.summary}</p>
                    {ev.contactLabel ? <p className="mt-1 text-xs text-[var(--fg-muted)]">{ev.contactLabel}</p> : null}
                  </div>
                  <span className="shrink-0 text-[11px] text-[var(--fg-subtle)]">{formatDateTime(ev.createdAt, { short: true })}</span>
                </div>
              </div>
            ))}
            {events.length === 0 && (
              <div className="px-6 py-10 text-center text-sm text-[var(--fg-muted)]">
                No events yet. Webhook events and send activity will appear here.
              </div>
            )}
          </div>
        </div>
      </div>

      <div className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-4 text-sm text-amber-900 dark:border-amber-900/40 dark:bg-amber-950/20 dark:text-amber-200">
        <div className="flex items-start gap-3">
          <AlertTriangle size={18} className="mt-0.5 shrink-0" />
          <div>
            <p className="font-semibold">Honest limits & safety</p>
            <p className="mt-1 leading-6 text-amber-800 dark:text-amber-300">
              Replyora uses official Meta APIs only. Private replies are limited by Meta (one private reply per comment and messaging-window rules apply). 
              Platform rate limits, App Review, and account permissions can affect delivery. &ldquo;Sent&rdquo; means the API accepted the request — not that the recipient read it.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
