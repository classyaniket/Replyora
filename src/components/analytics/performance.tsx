import Link from "next/link";
import { Activity, AlertCircle, MessageSquare, MousePointerClick, Zap } from "lucide-react";
import { ActivityChart } from "@/components/dashboard/activity-chart";
import { StatCard } from "@/components/ui/stat-card";
import { StatusBadge } from "@/components/ui/badge";
import { periodQuery, type Report } from "@/lib/analytics/metrics";
import { percent } from "@/lib/utils";

function comparison(value: number, baseline: number) {
  const diff = value - baseline;
  if (!diff) return "Unchanged vs prior period";
  return `${diff > 0 ? "+" : ""}${diff.toLocaleString()} vs prior period${baseline ? ` (${percent(diff, baseline)}%)` : ""}`;
}

const rate = (n: number, base: number) => base ? `${percent(n, base)}%` : "—";

export function Performance({ report }: { report: Report }) {
  const { period, daily, totals: t, previous, previousFrom, previousTo } = report;
  const funnel = [
    ...(!period.automation ? [{ label: "Comments received", value: t.commentsReceived, color: "bg-slate-400" }] : []),
    { label: "Automation triggers", value: t.automationsTriggered, color: "bg-brand-400" },
    { label: "Private replies sent", value: t.privateRepliesSent, color: "bg-brand-500" },
    { label: "Button taps", value: t.buttonTaps, color: "bg-violet-500" },
    { label: "Main DMs sent", value: t.mainDmsSent, color: "bg-mint-500" },
    { label: "Resource redirects", value: t.linkClicks, color: "bg-emerald-500" },
  ];
  const max = Math.max(1, ...funnel.map((item) => item.value));
  return (
    <>
      <div>
        <p className="muted mb-3 text-sm">{period.from} – {period.to} vs {previousFrom} – {previousTo} · UTC{period.to === new Date().toISOString().slice(0, 10) && " · Today is partial"}</p>
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard label="Triggers" value={t.automationsTriggered} change={comparison(t.automationsTriggered, previous.automationsTriggered)} icon={<Zap size={18} />} tone="brand" />
          <StatCard label="DMs accepted" value={t.dmsSent} change={comparison(t.dmsSent, previous.dmsSent)} icon={<MessageSquare size={18} />} tone="success" />
          <StatCard label="Button taps" value={t.buttonTaps} change={comparison(t.buttonTaps, previous.buttonTaps)} icon={<MousePointerClick size={18} />} tone="brand" />
          <StatCard label="Redirects" value={t.linkClicks} change={comparison(t.linkClicks, previous.linkClicks)} icon={<Activity size={18} />} />
        </div>
      </div>
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <div className="card card-pad min-w-0">
          <h2 className="section-title">Activity over time</h2>
          <div className="mt-4"><ActivityChart data={daily} interactive /></div>
        </div>
        <div className="card card-pad">
          <h2 className="section-title">Event funnel</h2>
          <p className="muted mt-1 text-sm">Event volumes, not unique users or a cohort.</p>
          <div className="mt-5 space-y-3">
            {funnel.map(({ label, color, value }) => (
              <div key={label}>
                <div className="flex justify-between gap-3 text-sm"><span className="muted">{label}</span><b>{value.toLocaleString()}</b></div>
                <div className="mt-1.5 h-2 rounded-full bg-[var(--bg-muted)]"><div className={`h-full rounded-full ${color}`} style={{ width: `${value / max * 100}%` }} /></div>
              </div>
            ))}
          </div>
          <p className="subtle mt-4 text-xs leading-5">{t.keywordMatches} keyword triggers · {t.automationsTriggered - t.keywordMatches} any-comment triggers. Taps can repeat and redirects can come from shared links or previews.</p>
        </div>
      </div>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="DM acceptance" value={rate(t.dmsSent, t.dmsSent + t.dmsFailed)} change={`${t.dmsFailed} terminal failures · excludes retries and skips`} icon={<AlertCircle size={18} />} tone={t.dmsFailed ? "warning" : "success"} />
        <StatCard label="Public replies sent" value={t.publicRepliesSent} change={`${t.publicRepliesFailed} failed · excluded from DMs`} />
        <StatCard label="Follow-ups sent" value={t.followUpsSent} change={`${t.followUpsScheduled} scheduled · ${t.followUpsCancelled} cancelled · ${t.followUpsFailed} failed`} />
        <StatCard label="Flows completed" value={t.flowsCompleted} change={`${t.flowsStarted} started · ${t.flowsFailed} failed · ${t.flowsCancelled} cancelled`} />
      </div>
    </>
  );
}

export function AutomationTable({ report }: { report: Report }) {
  const { performance, period } = report;
  return (
    <section className="card min-w-0">
      <div className="px-5 py-4 sm:px-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="section-title">Automation performance</h2>
          {period.automation && <Link className="text-sm font-medium text-brand-600" href={`/flows/${period.automation}`}>View flow and recent runs →</Link>}
        </div>
        <p className="muted mt-1 text-sm">Select an automation to isolate attributed events. Unattributed events and deleted rules appear only in overall totals.</p>
      </div>
      <div className="overflow-x-auto">
        <table className="table w-full min-w-[800px]">
          <thead><tr><th>Automation</th><th>Status now</th><th>Triggers</th><th>DMs sent</th><th>Failed</th><th>Acceptance</th><th>Taps</th><th>Redirects</th></tr></thead>
          <tbody>
            {performance.map((a) => <tr key={a.id} className="tabular-nums hover:bg-[var(--bg-muted)]/30">
              <td className="max-w-xs break-words"><Link prefetch={false} className="font-semibold text-brand-600 hover:underline" href={`/analytics?${periodQuery({ ...period, automation: a.id })}`}>{a.name}</Link></td>
              <td><StatusBadge status={a.status} /></td><td>{a.automationsTriggered}</td><td>{a.dmsSent}</td><td>{a.dmsFailed}</td>
              <td>{rate(a.dmsSent, a.dmsSent + a.dmsFailed)}</td><td>{a.buttonTaps}</td><td>{a.linkClicks}</td>
            </tr>)}
            {!performance.length && <tr><td colSpan={8}>No saved automations.</td></tr>}
          </tbody>
        </table>
      </div>
    </section>
  );
}

export function Breakdowns({ report }: { report: Report }) {
  const { totals: t, breakdowns } = report;
  const panels = [
    { kind: "keyword", title: "Matched keywords", unit: "triggers" },
    { kind: "media", title: "Posts & reels by ID", unit: "triggers with a media ID" },
    { kind: "resource", title: "Resource links", unit: "redirect requests" },
    { kind: "hour", title: "Peak hours · UTC", unit: "triggers" },
    { kind: "error", title: "Error categories", unit: "error events" },
  ];
  return (
    <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
      {panels.map(({ kind, title, unit }) => {
        const rows = breakdowns.filter((item) => item.kind === kind).slice(0, 10);
        return <section key={kind} className="card card-pad min-w-0">
          <h2 className="section-title">{title}</h2>
          <p className="muted mt-1 text-xs">Top 10 by {unit}</p>
          {!rows.length && <p className="muted mt-5 text-sm">No recorded {unit}.</p>}
          <ol className="mt-4 space-y-2.5">
            {rows.map(({ label, n }, i) => <li key={`${label}-${i}`} className="relative flex justify-between gap-3 rounded-lg px-3 py-2 text-sm">
              <span className="absolute inset-y-0 left-0 rounded-lg bg-[var(--accent-soft)] opacity-75" style={{ width: `${n / rows[0].n * 100}%` }} />
              <span className="relative break-all">{kind === "hour" ? `${label}:00 – ${label}:59` : label}</span><b className="relative">{n}</b>
            </li>)}
          </ol>
        </section>;
      })}
      <section className="card card-pad">
        <h2 className="section-title">Send diagnostics</h2>
        <dl className="mt-3 divide-y text-sm">
          {[
            ...(!report.period.automation ? [["Inbound DMs (account)", t.dmsReceived]] : []),
            ["Opening DMs (in private replies)", t.openingDmsSent], ["Private reply failures", t.privateRepliesFailed], ["Main DM failures", t.mainDmsFailed],
            ["Retries scheduled", t.retries], ["Provider rate limits", t.rateLimitedEvents], ["Duplicates ignored", t.duplicateEventsIgnored], ["Blocked by test mode", t.testBlocked],
          ].map(([label, n]) => <div key={label} className="flex justify-between gap-2 py-2.5"><dt className="muted">{label}</dt><dd className="font-semibold">{n}</dd></div>)}
        </dl>
        <Link className="mt-3 inline-block text-sm font-medium text-brand-600" href="/settings/health">Current queue health →</Link>
      </section>
    </div>
  );
}
