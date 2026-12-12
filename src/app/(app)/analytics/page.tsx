import Link from "next/link";
import { Download, BarChart3, Sparkles } from "lucide-react";
import { PageHeader } from "@/components/ui/page-header";
import { EmptyState } from "@/components/ui/empty-state";
import { PeriodPicker } from "@/components/analytics/period-picker";
import { AutomationTable, Breakdowns, Performance } from "@/components/analytics/performance";
import { EventLog } from "@/components/analytics/event-log";
import { metricsCsv, periodFromParams, periodQuery } from "@/lib/analytics/metrics";
import { readReport } from "@/lib/analytics/report";
import { getSession } from "@/lib/auth/session";
import { isSupabaseConfigured } from "@/lib/env";

export const dynamic = "force-dynamic";

export default async function AnalyticsPage({ searchParams }: { searchParams: Record<string, string | undefined> }) {
  const parsed = periodFromParams(searchParams);
  const ready = isSupabaseConfigured() && await getSession();
  const report = ready && parsed.success ? await readReport(parsed.data).catch(() => null) : null;
  const period = report?.period;
  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Analytics"
        title="Performance & event log"
        description="Sent means the API accepted a request, not that someone read it. Redirects count requests to tracked resource links, not downloads."
        actions={report && period ? (
          <div className="flex flex-wrap gap-2">
          <Link href={`/assistant?${periodQuery(period)}`} className="btn-primary btn-sm"><Sparkles size={14} /> Ask AI</Link>
          <a href={`data:text/csv;charset=utf-8,${encodeURIComponent(metricsCsv(report.daily, !!period.automation))}`}
            download={`replyora-${period.automation || "all"}-${period.from}-${period.to}.csv`} className="btn-secondary btn-sm">
            <Download size={16} /> Export daily CSV
          </a>
          </div>
        ) : null}
      />
      {!ready ? (
        <EmptyState icon={<BarChart3 size={24} />} title="Connect your event data" description="Configure owner login and Supabase, then apply the event analytics migration. Reports use only your stored events."
          action={<Link className="btn-secondary" href="/settings/health">Check setup</Link>} />
      ) : !report || !period ? (
        <EmptyState title={parsed.success ? "Report unavailable" : "Invalid filters"} description={parsed.success
          ? "Check that the selected automation still exists and the analytics migration has been applied."
          : "Choose a saved automation and a date range of 1–366 days, ending no later than today (UTC)."}
          action={<Link className="btn-secondary" href="/analytics">Reset filters</Link>} />
      ) : <>
        <PeriodPicker period={period} options={report.options} />
        {!report.eventCount && <EmptyState title="No events in this period" description="Try a wider date range or check your webhook connection. A zero means no matching events were recorded." />}
        <Performance report={report} />
        <AutomationTable report={report} />
        <Breakdowns report={report} />
        <EventLog report={report} params={searchParams} />
      </>}
    </div>
  );
}
