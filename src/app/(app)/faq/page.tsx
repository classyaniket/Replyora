import { MessageSquareText, Bot, ShieldCheck } from "lucide-react";
import { PageHeader } from "@/components/ui/page-header";
import { DataSourceBanner } from "@/components/ui/data-source-banner";
import { listFaqs } from "@/lib/data";
import { formatDateTime } from "@/lib/utils";

export const dynamic = "force-dynamic";

export default async function FaqPage() {
  const res = await listFaqs();
  const items = res.items;

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="FAQ"
        title="Rule-based FAQ replies"
        description="Create simple keyword-based answers for common DMs. Rule-based replies work without any paid AI. AI is optional and disabled by default."
      />

      <DataSourceBanner source={res.source} notice={res.notice} />

      <div className="grid gap-4 lg:grid-cols-3">
        <div className="card card-pad">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--accent-soft)] text-[var(--accent)]"><MessageSquareText size={18} /></div>
          <h2 className="mt-4 text-sm font-semibold text-[var(--fg)]">Rule-based first</h2>
          <p className="mt-2 text-sm leading-6 text-[var(--fg-muted)]">Match incoming messages by keyword or exact phrase and reply with a prewritten answer. Predictable and free.</p>
        </div>
        <div className="card card-pad">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--bg-muted)] text-[var(--fg-muted)]"><Bot size={18} /></div>
          <h2 className="mt-4 text-sm font-semibold text-[var(--fg)]">AI is optional</h2>
          <p className="mt-2 text-sm leading-6 text-[var(--fg-muted)]">Any AI integration must be opt-in, cost-reviewed, and grounded in your own content. Never send ungrounded claims.</p>
        </div>
        <div className="card card-pad">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 dark:bg-emerald-950/20 dark:text-emerald-400"><ShieldCheck size={18} /></div>
          <h2 className="mt-4 text-sm font-semibold text-[var(--fg)]">Safe fallback</h2>
          <p className="mt-2 text-sm leading-6 text-[var(--fg-muted)]">When no rule matches, Replyora should hand off to the owner instead of guessing.</p>
        </div>
      </div>

      <div className="card">
        <div className="border-b px-5 py-4 sm:px-6">
          <h2 className="section-title">FAQ rules</h2>
          <p className="mt-1 text-sm text-[var(--fg-muted)]">These rules are used as a knowledge base for quick replies.</p>
        </div>
        <div className="divide-y">
          {items.map((faq) => (
            <div key={faq.id} className="px-5 py-5 sm:px-6">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-sm font-semibold text-[var(--fg)]">{faq.question}</h3>
                    <span className={`badge ${faq.enabled ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/20 dark:text-emerald-300" : "bg-[var(--bg-muted)] text-[var(--fg-muted)]"}`}>
                      {faq.enabled ? "Enabled" : "Disabled"}
                    </span>
                    <span className="pill">{faq.matchMode}</span>
                  </div>
                  <p className="mt-2 text-sm leading-6 text-[var(--fg-muted)]">{faq.answer}</p>
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {faq.keywords.map((k) => <span key={k} className="pill">{k}</span>)}
                  </div>
                </div>
                <span className="shrink-0 text-xs text-[var(--fg-subtle)]">Updated {formatDateTime(faq.updatedAt, { short: true })}</span>
              </div>
            </div>
          ))}
          {items.length === 0 && (
            <div className="px-6 py-10 text-center text-sm text-[var(--fg-muted)]">No FAQ rules yet.</div>
          )}
        </div>
      </div>

      <div className="rounded-2xl border bg-[var(--bg-muted)]/30 px-4 py-4 text-sm text-[var(--fg-muted)]">
        <p className="font-medium text-[var(--fg)]">Next step (DB-backed CRUD)</p>
        <p className="mt-1 leading-6">This MVP shows the FAQ structure and rule-based model. The next iteration should add create/edit/delete API routes and a Supabase-backed FAQ table (already included in the schema) so rules can be managed from the UI.</p>
      </div>
    </div>
  );
}
