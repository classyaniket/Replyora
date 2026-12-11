import { FileText, AlertCircle } from "lucide-react";
import { PageHeader } from "@/components/ui/page-header";
import { DataSourceBanner } from "@/components/ui/data-source-banner";
import { StatusBadge } from "@/components/ui/badge";
import { listForms } from "@/lib/data";
import { formatDateTime } from "@/lib/utils";

export const dynamic = "force-dynamic";

export default async function FormsPage() {
  const res = await listForms();
  const forms = res.items;

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Forms"
        title="Forms & lead capture"
        description="Collect information with simple forms. Keep data minimal, get consent, and never promise Instagram DM follow-up unless Meta policy allows it."
      />

      <DataSourceBanner source={res.source} notice={res.notice} />

      <div className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900 dark:border-amber-900/40 dark:bg-amber-950/20 dark:text-amber-200">
        <div className="flex items-start gap-3">
          <AlertCircle size={18} className="mt-0.5 shrink-0" />
          <div>
            <p className="font-semibold">Policy note</p>
            <p className="mt-1 leading-6">A form submission does not create permission to send Instagram DMs. Only message users through Instagram when an eligible conversation exists and Meta policy permits it.</p>
          </div>
        </div>
      </div>

      <div className="grid gap-4">
        {forms.map((form) => (
          <div key={form.id} className="card card-pad">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-base font-semibold text-[var(--fg)]">{form.name}</h2>
                  <StatusBadge status={form.status} />
                </div>
                {form.description ? <p className="mt-2 text-sm leading-6 text-[var(--fg-muted)]">{form.description}</p> : null}
                <div className="mt-3 flex flex-wrap gap-2">
                  {form.fields.slice(0, 6).map((f) => (
                    <span key={f.id} className="pill">{f.label}</span>
                  ))}
                  {form.fields.length > 6 ? <span className="pill">+{form.fields.length - 6} more</span> : null}
                </div>
              </div>
              <div className="shrink-0 text-sm text-[var(--fg-muted)]">
                <p><span className="font-medium text-[var(--fg)]">{form.submissionCount}</span> submissions</p>
                <p className="mt-1 text-xs text-[var(--fg-subtle)]">Updated {formatDateTime(form.updatedAt, { short: true })}</p>
              </div>
            </div>
          </div>
        ))}
        {forms.length === 0 && (
          <div className="card flex flex-col items-center justify-center px-6 py-12 text-center">
            <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-[var(--bg-muted)] text-[var(--fg-muted)]"><FileText size={24} /></div>
            <h3 className="text-base font-semibold text-[var(--fg)]">No forms yet</h3>
            <p className="mt-2 max-w-md text-sm leading-6 text-[var(--fg-muted)]">Form builder CRUD is the next step. The schema is ready for form definitions and submissions.</p>
          </div>
        )}
      </div>
    </div>
  );
}
