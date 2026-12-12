import Link from "next/link";
import { BarChart3, Sparkles } from "lucide-react";
import { PageHeader } from "@/components/ui/page-header";
import { EmptyState } from "@/components/ui/empty-state";
import { PeriodPicker } from "@/components/analytics/period-picker";
import { periodFromParams, periodQuery } from "@/lib/analytics/metrics";
import { readReport } from "@/lib/analytics/report";
import { assistantConfig } from "@/lib/assistant/provider";
import { getSession } from "@/lib/auth/session";
import { isSupabaseConfigured } from "@/lib/env";
import { Conversation } from "./conversation";

export const dynamic = "force-dynamic";

export default async function AssistantPage({ searchParams }: { searchParams: Record<string, string | undefined> }) {
  const parsed = periodFromParams(searchParams);
  const ready = isSupabaseConfigured() && await getSession();
  const report = ready && parsed.success ? await readReport(parsed.data).catch(() => null) : null;
  const query = report && periodQuery(report.period);
  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <PageHeader eyebrow="AI Assistant" title="Ask Replyora"
        description="Explore your automation results, compare periods and investigate queue issues. This assistant is read-only. Check its interpretation against the source values."
        actions={query && <Link className="btn-secondary" href={`/analytics?${query}`}><BarChart3 size={16} /> Open report</Link>} />
      {report && <PeriodPicker period={report.period} options={report.options} action="/assistant" />}
      {!ready || !assistantConfig() ? (
        <section className="card card-pad space-y-4 text-sm">
          <h2 className="section-title flex items-center gap-2"><Sparkles size={18} className="text-[var(--accent)]" /> Connect the assistant</h2>
          {!ready && <p>Set up owner login and Supabase, then apply the analytics migration to enable live reports.</p>}
          {!assistantConfig() && <p className="leading-6">Set <code>AI_CHAT_URL</code> to your provider’s full HTTPS Chat Completions endpoint, <code>AI_MODEL</code> to its model ID and <code>AI_API_KEY</code> to the bearer key in your server environment. Redeploy after saving.</p>}
          <p className="muted leading-6">Review pricing and retention first. Only submitting a question sends it, recent questions, automation names, rule settings, keyword labels and aggregate figures to your provider. No customer message bodies, raw events or contact IDs are included from the database.</p>
        </section>
      ) : !report ? <EmptyState title="Unable to load report" description="Check the date range, selected rule and database migrations. No request was made to your AI provider."
        action={<Link className="btn-secondary" href="/assistant">Reset filters</Link>} /> : <>
        {!report.eventCount && <p className="muted text-sm">No events were recorded in this period. Questions about current rule status and queue counts are still available.</p>}
        <Conversation key={query} period={report.period} />
      </>}
    </div>
  );
}
