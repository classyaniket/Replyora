import { Download, BarChart3 } from "lucide-react";
import { PageHeader } from "@/components/ui/page-header";
import { DataSourceBanner } from "@/components/ui/data-source-banner";
import { StatCard } from "@/components/ui/stat-card";
import { StatusBadge } from "@/components/ui/badge";
import { ActivityChart } from "@/components/dashboard/activity-chart";
import { listDailyMetrics, listEvents } from "@/lib/data";
import { formatDateTime, percent } from "@/lib/utils";

export const dynamic = "force-dynamic";

export default async function AnalyticsPage() {
  const [metricsRes, eventsRes] = await Promise.all([listDailyMetrics(14), listEvents(100)]);
  const metrics = metricsRes.items;
  const events = eventsRes.items;

  const totals = metrics.reduce(
    (acc, d) => {
      acc.comments += d.commentsReceived;
      acc.matches += d.keywordMatches;
      acc.triggered += d.automationsTriggered;
      acc.privateSent += d.privateRepliesSent;
      acc.privateFailed += d.privateRepliesFailed;
      acc.openingSent += d.openingDmsSent;
      acc.taps += d.buttonTaps;
      acc.mainSent += d.mainDmsSent;
      acc.mainFailed += d.mainDmsFailed;
      acc.clicks += d.linkClicks;
      acc.duplicates += d.duplicateEventsIgnored;
      acc.rateLimited += d.rateLimitedEvents;
      acc.followUpsScheduled += d.followUpsScheduled;
      acc.followUpsSent += d.followUpsSent;
      acc.followUpsCancelled += d.followUpsCancelled;
      return acc;
    },
    {
      comments: 0, matches: 0, triggered: 0, privateSent: 0, privateFailed: 0,
      openingSent: 0, taps: 0, mainSent: 0, mainFailed: 0, clicks: 0, duplicates: 0, rateLimited: 0,
      followUpsScheduled: 0, followUpsSent: 0, followUpsCancelled: 0,
    },
  );

  const funnel = [
    { label: "Comments received", value: totals.comments, color: "bg-slate-300 dark:bg-slate-600" },
    { label: "Keyword matches", value: totals.matches, color: "bg-brand-300" },
    { label: "Automations triggered", value: totals.triggered, color: "bg-brand-400" },
    { label: "Private replies sent", value: totals.privateSent, color: "bg-brand-500" },
    { label: "Button taps", value: totals.taps, color: "bg-violet-500" },
    { label: "Main DMs sent", value: totals.mainSent, color: "bg-mint-500" },
    { label: "Link clicks (redirect)", value: totals.clicks, color: "bg-emerald-500" },
  ];
  const funnelMax = Math.max(1, ...funnel.map((f) => f.value));

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Analytics"
        title="Performance & event log"
        description="Honest metrics from real webhook/API events. “Sent” means the API accepted the request — not proof of read or delivery unless a provider event confirms it."
        actions={
          <a
            href={`data:text/csv;charset=utf-8,${encodeURIComponent(toCsv(metrics))}`}
            download={`replyora-metrics-${new Date().toISOString().slice(0, 10)}.csv`}
            className="btn-secondary"
          >
            <Download size={16} />
            Export CSV
          </a>
        }
      />

      <DataSourceBanner source={metricsRes.source} notice={metricsRes.notice} />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Comments received" value={totals.comments} change="Last 14 days" icon={<BarChart3 size={18} />} />
        <StatCard label="Private replies sent" value={totals.privateSent} change={totals.privateFailed > 0 ? `${totals.privateFailed} failed` : "No failures"} tone={totals.privateFailed > 0 ? "warning" : "success"} />
        <StatCard label="Button taps" value={totals.taps} change={totals.privateSent > 0 ? `${percent(totals.taps, totals.privateSent)}% of private replies` : "—"} tone="brand" />
        <StatCard label="Link clicks (redirect)" value={totals.clicks} change="Logged redirect requests only" tone="success" />
      </div>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <div className="card card-pad">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h2 className="section-title">Activity over time</h2>
              <p className="mt-1 text-sm text-[var(--fg-muted)]">Daily triggers and confirmed private replies.</p>
            </div>
          </div>
          <div className="mt-5">
            <ActivityChart data={metrics} />
          </div>
        </div>

        <div className="card card-pad">
          <h2 className="section-title">Funnel</h2>
          <p className="mt-1 text-sm text-[var(--fg-muted)]">From comment to link click (last 14 days).</p>
          <div className="mt-5 space-y-3">
            {funnel.map((step) => (
              <div key={step.label}>
                <div className="flex items-center justify-between gap-3 text-sm">
                  <span className="text-[var(--fg-muted)]">{step.label}</span>
                  <span className="font-medium text-[var(--fg)]">
                    {step.value}{" "}
                    <span className="text-xs font-normal text-[var(--fg-subtle)]">
                      ({percent(step.value, funnelMax)}%)
                    </span>
                  </span>
                </div>
                <div className="mt-1.5 h-2.5 rounded-full bg-[var(--bg-muted)]">
                  <div className={`h-2.5 rounded-full ${step.color}`} style={{ width: `${Math.max(2, (step.value / funnelMax) * 100)}%` }} />
                </div>
              </div>
            ))}
          </div>
          <p className="mt-5 text-xs leading-5 text-[var(--fg-subtle)]">
            Notes: “Link clicks” are logged redirect clicks, not proof of download. “Button taps” are postback/quick-reply events received.
          </p>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="card card-pad">
          <p className="text-sm font-medium text-[var(--fg-muted)]">Follow-ups</p>
          <p className="mt-2 text-2xl font-semibold text-[var(--fg)]">{totals.followUpsSent}</p>
          <p className="mt-1 text-xs text-[var(--fg-subtle)]">{totals.followUpsScheduled} scheduled · {totals.followUpsCancelled} cancelled</p>
        </div>
        <div className="card card-pad">
          <p className="text-sm font-medium text-[var(--fg-muted)]">Duplicates ignored</p>
          <p className="mt-2 text-2xl font-semibold text-[var(--fg)]">{totals.duplicates}</p>
          <p className="mt-1 text-xs text-[var(--fg-subtle)]">Idempotency protected</p>
        </div>
        <div className="card card-pad">
          <p className="text-sm font-medium text-[var(--fg-muted)]">Rate-limited events</p>
          <p className="mt-2 text-2xl font-semibold text-[var(--fg)]">{totals.rateLimited}</p>
          <p className="mt-1 text-xs text-[var(--fg-subtle)]">Backoff / queue protection</p>
        </div>
        <div className="card card-pad">
          <p className="text-sm font-medium text-[var(--fg-muted)]">Failures</p>
          <p className="mt-2 text-2xl font-semibold text-[var(--fg)]">{totals.privateFailed + totals.mainFailed}</p>
          <p className="mt-1 text-xs text-[var(--fg-subtle)]">Private + main DM failures</p>
        </div>
      </div>

      <div className="card">
        <div className="border-b px-5 py-4 sm:px-6">
          <h2 className="section-title">Event log</h2>
          <p className="mt-1 text-sm text-[var(--fg-muted)]">Recent webhook, queue, and send events. Sensitive payloads are redacted by default.</p>
        </div>
        <div className="overflow-x-auto">
          <table className="table min-w-[860px]">
            <thead>
              <tr>
                <th>Time</th>
                <th>Status</th>
                <th>Event</th>
                <th>Summary</th>
                <th>Contact</th>
                <th>Automation</th>
              </tr>
            </thead>
            <tbody>
              {events.map((ev) => (
                <tr key={ev.id} className="hover:bg-[var(--bg-muted)]/30">
                  <td className="whitespace-nowrap text-xs text-[var(--fg-muted)]">{formatDateTime(ev.createdAt)}</td>
                  <td><StatusBadge status={ev.status} /></td>
                  <td className="whitespace-nowrap text-xs text-[var(--fg-muted)]">{ev.eventType}</td>
                  <td className="min-w-[280px] text-sm text-[var(--fg)]">
                    <div>{ev.summary}</div>
                    {ev.detail ? <div className="mt-1 text-xs text-[var(--fg-subtle)]">{ev.detail}</div> : null}
                  </td>
                  <td className="whitespace-nowrap text-xs text-[var(--fg-muted)]">{ev.contactLabel ?? "—"}</td>
                  <td className="min-w-[180px] text-xs text-[var(--fg-muted)]">{ev.automationName ?? "—"}</td>
                </tr>
              ))}
              {events.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-4 py-10 text-center text-sm text-[var(--fg-muted)]">
                    No events yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

function toCsv(metrics: { date: string; commentsReceived: number; keywordMatches: number; automationsTriggered: number; privateRepliesSent: number; privateRepliesFailed: number; openingDmsSent: number; buttonTaps: number; mainDmsSent: number; mainDmsFailed: number; followUpsScheduled: number; followUpsSent: number; followUpsCancelled: number; linkClicks: number; duplicateEventsIgnored: number; rateLimitedEvents: number }[]) {
  const header = [
    "date","comments_received","keyword_matches","automations_triggered","private_replies_sent","private_replies_failed","opening_dms_sent","button_taps","main_dms_sent","main_dms_failed","follow_ups_scheduled","follow_ups_sent","follow_ups_cancelled","link_clicks","duplicate_events_ignored","rate_limited_events"
  ];
  const rows = metrics.map((m) => [
    m.date, m.commentsReceived, m.keywordMatches, m.automationsTriggered, m.privateRepliesSent, m.privateRepliesFailed, m.openingDmsSent, m.buttonTaps, m.mainDmsSent, m.mainDmsFailed, m.followUpsScheduled, m.followUpsSent, m.followUpsCancelled, m.linkClicks, m.duplicateEventsIgnored, m.rateLimitedEvents
  ]);
  return [header, ...rows].map((r) => r.join(",")).join("\n");
}
